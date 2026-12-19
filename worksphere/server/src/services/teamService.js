import AppError from "../utils/AppError.js";
import withTransaction from "./withTransaction.js";

const idString = (value) => (value == null ? null : String(value._id ?? value));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const safeUserFields = "name email role isActive departmentId";

const toSafeTeam = (team, department, users) => {
  const userById = new Map(users.map((user) => [idString(user._id), user]));
  const toPerson = (id) => {
    const user = userById.get(idString(id));
    return user
      ? {
          id: idString(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive
        }
      : null;
  };
  return {
    id: idString(team._id ?? team.id),
    name: team.name,
    description: team.description,
    department: department
      ? { id: idString(department._id), name: department.name, isActive: department.isActive }
      : null,
    manager: toPerson(team.managerId),
    members: (team.memberIds ?? []).map(toPerson).filter(Boolean),
    isActive: team.isActive,
    createdBy: idString(team.createdBy),
    createdAt: team.createdAt,
    updatedAt: team.updatedAt
  };
};

const createTeamService = ({ TeamModel, DepartmentModel, UserModel, ProjectModel, TaskModel }) => {
  const teamById = (id, session) => {
    let query = TeamModel.findById(id);
    if (session) query = query.session(session);
    return query;
  };

  const requireActiveTeam = async (id, session) => {
    const team = await teamById(id, session);
    if (!team || !team.isActive) {
      throw new AppError(404, "Active team not found", "TEAM_NOT_FOUND");
    }
    return team;
  };

  const requireActiveDepartment = async (id, session) => {
    const department = await DepartmentModel.findById(id)
      .session(session)
      .select("name isActive");
    if (!department || !department.isActive) {
      throw new AppError(400, "Department must exist and be active", "INVALID_DEPARTMENT");
    }
    return department;
  };

  const validateUsers = async (ids, departmentId, roles, session, conflictStatus = 400) => {
    const uniqueIds = [...new Set(ids.map(String))];
    if (!uniqueIds.length) return [];
    const users = await UserModel.find({ _id: { $in: uniqueIds } })
      .select(safeUserFields)
      .session(session)
      .lean();
    const byId = new Map(users.map((user) => [idString(user._id), user]));
    const invalid = uniqueIds.filter((id) => {
      const user = byId.get(id);
      return !user ||
        !user.isActive ||
        !roles.includes(user.role) ||
        idString(user.departmentId) !== String(departmentId);
    });
    if (invalid.length) {
      throw new AppError(
        conflictStatus,
        "Assigned users must be active, role-eligible, and belong to the team's department",
        conflictStatus === 409
          ? "ACTIVE_TEAM_ASSIGNMENT_CONFLICT"
          : "INVALID_TEAM_ASSIGNMENT",
        { userIds: invalid }
      );
    }
    return uniqueIds.map((id) => byId.get(id));
  };

  const touchDepartment = async (id, session, mustBeActive = true) => {
    const result = await DepartmentModel.updateOne(
      { _id: id, ...(mustBeActive ? { isActive: true } : {}) },
      { $inc: { organizationVersion: 1 } },
      { session }
    );
    if (result.matchedCount !== 1) {
      throw new AppError(409, "Department changed; retry the request", "ORGANIZATION_CONFLICT");
    }
  };

  const touchUsers = async (ids, session, requireAll = true) => {
    const uniqueIds = [...new Set(ids.map(idString).filter(Boolean))];
    if (!uniqueIds.length) return;
    const result = await UserModel.updateMany(
      { _id: { $in: uniqueIds } },
      { $inc: { organizationVersion: 1 } },
      { session }
    );
    if (requireAll && result.matchedCount !== uniqueIds.length) {
      throw new AppError(409, "A team member changed; retry the request", "ORGANIZATION_CONFLICT");
    }
  };

  const getTeamSummary = async (team) => {
    const ids = [...new Set([
      idString(team.managerId),
      ...(team.memberIds ?? []).map(idString)
    ].filter(Boolean))];
    const [department, users] = await Promise.all([
      DepartmentModel.findById(team.departmentId).select("name isActive").lean(),
      ids.length
        ? UserModel.find({ _id: { $in: ids } }).select(safeUserFields).lean()
        : []
    ]);
    return toSafeTeam(team, department, users);
  };

  const ensureReadable = async (requester, team) => {
    if (requester.role === "admin") return;
    const requesterId = idString(requester._id ?? requester.id);
    if (
      (
        idString(team.managerId) !== requesterId &&
        !(team.memberIds ?? []).some((id) => idString(id) === requesterId)
      )
    ) {
      throw new AppError(404, "Team not found", "TEAM_NOT_FOUND");
    }
  };

  const rejectDuplicateKey = (error) => {
    if (error?.code === 11000) {
      throw new AppError(409, "An active team with this name already exists in the department", "TEAM_EXISTS");
    }
    throw error;
  };

  return {
    async list(requester, filters) {
      const query = {};
      if (requester.role !== "admin") {
        const requesterId = idString(requester._id ?? requester.id);
        query.isActive = true;
        query.$or = [{ managerId: requesterId }, { memberIds: requesterId }];
      }
      if (filters.status) query.isActive = filters.status === "active";
      if (filters.departmentId) query.departmentId = filters.departmentId;
      if (filters.search) query.name = new RegExp(escapeRegex(filters.search), "i");

      const [total, teams] = await Promise.all([
        TeamModel.countDocuments(query),
        TeamModel.find(query)
          .select("name description departmentId managerId memberIds isActive createdBy createdAt updatedAt")
          .sort({ name: 1, _id: 1 })
          .skip((filters.page - 1) * filters.limit)
          .limit(filters.limit)
          .lean()
      ]);
      return {
        teams: await Promise.all(teams.map(getTeamSummary)),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit)
        }
      };
    },

    async getById(requester, id) {
      const team = await teamById(id);
      if (!team) throw new AppError(404, "Team not found", "TEAM_NOT_FOUND");
      await ensureReadable(requester, team);
      return getTeamSummary(team);
    },

    async create(input, createdBy) {
      try {
        const created = await withTransaction(TeamModel, async (session) => {
          const department = await requireActiveDepartment(input.departmentId, session);
          const memberIds = input.memberIds ?? [];
          await validateUsers([input.managerId], input.departmentId, ["manager"], session);
          await validateUsers(memberIds, input.departmentId, ["employee"], session);
          await touchDepartment(input.departmentId, session);
          await touchUsers([input.managerId, ...memberIds], session);
          const [team] = await TeamModel.create([{
            name: input.name,
            description: input.description ?? "",
            departmentId: department._id,
            managerId: input.managerId,
            memberIds,
            createdBy
          }], { session });
          return team;
        });
        return this.getById({ role: "admin" }, idString(created._id));
      } catch (error) {
        rejectDuplicateKey(error);
      }
    },

    async update(id, changes) {
      try {
        let updated;
        if (changes.departmentId) {
          updated = await withTransaction(TeamModel, async (session) => {
            const team = await requireActiveTeam(id, session);
            if (idString(team.departmentId) !== String(changes.departmentId)) {
              if (ProjectModel) {
                const activeProjects = await ProjectModel.find({
                  teamId: id,
                  isActive: true
                })
                  .select("name")
                  .session(session)
                  .lean();
                if (activeProjects.length) {
                  throw new AppError(
                    409,
                    "Resolve active project assignments before changing the team department",
                    "ACTIVE_PROJECTS_EXIST",
                    { projects: activeProjects.map((project) => project.name) }
                  );
                }
              }
              const targetDepartment = await requireActiveDepartment(changes.departmentId, session);
              const existingIds = [
                ...(team.managerId ? [idString(team.managerId)] : []),
                ...(team.memberIds ?? []).map(idString)
              ];
              if (team.managerId) {
                await validateUsers(
                  [team.managerId],
                  changes.departmentId,
                  ["manager"],
                  session,
                  409
                );
              }
              await validateUsers(
                team.memberIds ?? [],
                changes.departmentId,
                ["employee"],
                session,
                409
              );
              await touchDepartment(team.departmentId, session, false);
              await touchDepartment(targetDepartment._id, session);
              await touchUsers(existingIds, session);
              team.departmentId = targetDepartment._id;
            }
            Object.assign(team, { ...changes, departmentId: team.departmentId });
            return team.save({ session });
          });
        } else {
          const team = await TeamModel.findById(id);
          if (!team || !team.isActive) throw new AppError(404, "Active team not found", "TEAM_NOT_FOUND");
          Object.assign(team, changes);
          updated = await team.save();
        }
        return this.getById({ role: "admin" }, idString(updated._id));
      } catch (error) {
        rejectDuplicateKey(error);
      }
    },

    async setManager(id, managerId) {
      const updated = await withTransaction(TeamModel, async (session) => {
        const team = await requireActiveTeam(id, session);
        await requireActiveDepartment(team.departmentId, session);
        if (managerId && (team.memberIds ?? []).some((memberId) => idString(memberId) === String(managerId))) {
          throw new AppError(
            409,
            "Remove the user from team membership before assigning them as manager",
            "TEAM_ASSIGNMENT_CONFLICT"
          );
        }
        if (managerId) {
          await validateUsers([managerId], team.departmentId, ["manager"], session);
        }
        await touchDepartment(team.departmentId, session);
        await touchUsers([team.managerId, managerId], session, false);
        team.managerId = managerId;
        return team.save({ session });
      });
      return this.getById({ role: "admin" }, idString(updated._id));
    },

    async addMember(id, userId) {
      const updated = await withTransaction(TeamModel, async (session) => {
        const team = await requireActiveTeam(id, session);
        await requireActiveDepartment(team.departmentId, session);
        if ((team.memberIds ?? []).some((memberId) => idString(memberId) === String(userId))) {
          throw new AppError(409, "User is already a team member", "TEAM_MEMBER_EXISTS");
        }
        await validateUsers([userId], team.departmentId, ["employee"], session);
        await touchDepartment(team.departmentId, session);
        await touchUsers([userId], session);
        team.memberIds.addToSet
          ? team.memberIds.addToSet(userId)
          : team.memberIds.push(userId);
        return team.save({ session });
      });
      return this.getById({ role: "admin" }, idString(updated._id));
    },

    async removeMember(id, userId) {
      const updated = await withTransaction(TeamModel, async (session) => {
        const team = await requireActiveTeam(id, session);
        const existing = (team.memberIds ?? []).some(
          (memberId) => idString(memberId) === String(userId)
        );
        if (!existing) {
          throw new AppError(404, "Team member not found", "TEAM_MEMBER_NOT_FOUND");
        }
        if (TaskModel && ProjectModel) {
          const projectIds = await ProjectModel.find({ teamId: id, isActive: true })
            .session(session)
            .distinct("_id");
          const outstanding = await TaskModel.countDocuments({
            projectId: { $in: projectIds },
            assigneeId: userId,
            isActive: true,
            status: { $nin: ["done", "cancelled"] }
          }).session(session);
          if (outstanding) {
            throw new AppError(
              409,
              "Resolve this employee's outstanding team tasks before removing them",
              "ACTIVE_TASK_ASSIGNMENTS_EXIST"
            );
          }
        }
        await touchUsers([userId], session, false);
        team.memberIds = team.memberIds.filter(
          (memberId) => idString(memberId) !== String(userId)
        );
        return team.save({ session });
      });
      return this.getById({ role: "admin" }, idString(updated._id));
    },

    async archive(id) {
      const updated = await withTransaction(TeamModel, async (session) => {
        const team = await requireActiveTeam(id, session);
        if (ProjectModel) {
          const activeProjects = await ProjectModel.find({
            teamId: id,
            isActive: true
          })
            .select("name")
            .session(session)
            .lean();
          if (activeProjects.length) {
            throw new AppError(
              409,
              "Archive or move active projects before archiving this team",
              "ACTIVE_PROJECTS_EXIST",
              { projects: activeProjects.map((project) => project.name) }
            );
          }
        }
        await touchDepartment(team.departmentId, session, false);
        await touchUsers([team.managerId, ...(team.memberIds ?? [])], session, false);
        team.isActive = false;
        return team.save({ session });
      });
      return this.getById({ role: "admin" }, idString(updated._id));
    }
  };
};

export default createTeamService;
