import AppError from "../utils/AppError.js";
import withTransaction from "./withTransaction.js";

const userId = (user) => String(user._id ?? user.id);
const idString = (value) => (value == null ? null : String(value._id ?? value));
const safeUserFields = "name email role isActive departmentId";
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const asLeanQuery = (query) => query.select(safeUserFields).lean();

const createUserService = ({ UserModel, TeamModel, DepartmentModel, ProjectModel, TaskModel }) => {
  const loadTeamScope = async (user) => {
    const id = userId(user);
    return TeamModel.find({
      isActive: true,
      $or: [{ managerId: id }, { memberIds: id }]
    })
      .select("name departmentId managerId memberIds isActive")
      .lean();
  };

  const loadTeamsFor = async (user) => {
    const id = userId(user);
    return TeamModel.find({
      ...(user.role === "admin" ? {} : { isActive: true }),
      $or: [{ managerId: id }, { memberIds: id }]
    })
      .select("name departmentId managerId memberIds isActive")
      .lean();
  };

  const loadTeamsForUsers = async (users) => {
    const userIds = users.map(userId);
    if (!userIds.length) return [];
    return TeamModel.find({
      $or: [
        { managerId: { $in: userIds } },
        { memberIds: { $in: userIds } }
      ]
    })
      .select("name departmentId managerId memberIds isActive")
      .lean();
  };

  const decorateUsers = async (users, teams) => {
    const departmentIds = [...new Set(
      users.map((user) => idString(user.departmentId)).filter(Boolean)
    )];
    const departments = departmentIds.length
      ? await DepartmentModel.find({ _id: { $in: departmentIds } })
          .select("name")
          .lean()
      : [];
    const departmentNames = new Map(
      departments.map((department) => [idString(department._id), department.name])
    );

    return users.map((user) => {
      const id = userId(user);
      const departmentId = idString(user.departmentId);
      return {
        id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        department: departmentId
          ? { id: departmentId, name: departmentNames.get(departmentId) ?? null }
          : null,
        teams: teams
          .filter((team) =>
            idString(team.managerId) === id ||
            (team.memberIds ?? []).some((memberId) => idString(memberId) === id)
          )
          .map((team) => ({
            id: idString(team._id),
            name: team.name,
            role: idString(team.managerId) === id ? "manager" : "member",
            isActive: team.isActive
          }))
      };
    });
  };

  const ensureScopedRead = async (requester, targetId) => {
    if (requester.role === "admin" || userId(requester) === String(targetId)) {
      return;
    }

    const teams = await loadTeamScope(requester);
    const allowed = teams.some((team) =>
      idString(team.managerId) === String(targetId) ||
      (team.memberIds ?? []).some((memberId) => idString(memberId) === String(targetId))
    );
    if (!allowed) {
      throw new AppError(404, "User not found", "USER_NOT_FOUND");
    }
  };

  const findConflictingTeamAssignments = async (user, changes, session) => {
    const id = userId(user);
    const teams = await TeamModel.find({
      isActive: true,
      $or: [{ managerId: id }, { memberIds: id }]
    })
      .select("name departmentId managerId memberIds")
      .session(session)
      .lean();
    const reasons = [];

    if (changes.isActive === false && teams.length) {
      reasons.push("active team assignments");
    }
    for (const team of teams) {
      const isManager = idString(team.managerId) === id;
      const isMember = (team.memberIds ?? []).some(
        (memberId) => idString(memberId) === id
      );
      if (changes.role && isManager && changes.role !== "manager") {
        reasons.push(`manager assignment for team "${team.name}"`);
      }
      if (changes.role && isMember && changes.role !== "employee") {
        reasons.push(`membership in team "${team.name}"`);
      }
      if (
        Object.hasOwn(changes, "departmentId") &&
        idString(changes.departmentId) !== idString(team.departmentId)
      ) {
        reasons.push(`department assignment for team "${team.name}"`);
      }
    }
    if (ProjectModel) {
      const activeProjects = await ProjectModel.find({
        isActive: true,
        managerId: id
      })
        .select("name departmentId")
        .session(session)
        .lean();
      for (const project of activeProjects) {
        if (changes.isActive === false) {
          reasons.push(`project manager assignment for project "${project.name}"`);
        }
        if (changes.role && changes.role !== "manager") {
          reasons.push(`project manager assignment for project "${project.name}"`);
        }
        if (
          Object.hasOwn(changes, "departmentId") &&
          idString(changes.departmentId) !== idString(project.departmentId)
        ) {
          reasons.push(`project manager department for project "${project.name}"`);
        }
      }
      if (TaskModel) {
        const activeTasks = await TaskModel.find({
          assigneeId: id,
          isActive: true,
          status: { $nin: ["done", "cancelled"] }
        })
          .select("title")
          .session(session)
          .lean();
        for (const task of activeTasks) {
          if (changes.isActive === false) {
            reasons.push(`active task assignment for task "${task.title}"`);
          }
          if (changes.role && changes.role !== "employee") {
            reasons.push(`task assignee role for task "${task.title}"`);
          }
          if (Object.hasOwn(changes, "departmentId")) {
            reasons.push(`task assignee department for task "${task.title}"`);
          }
        }
      }
    }
    return [...new Set(reasons)];
  };

  const assertActiveDepartment = async (departmentId, session) => {
    if (departmentId == null) return;
    const department = await DepartmentModel.findById(departmentId)
      .select("isActive")
      .session(session)
      .lean();
    if (!department || !department.isActive) {
      throw new AppError(
        400,
        "Department must exist and be active",
        "INVALID_DEPARTMENT"
      );
    }
    const result = await DepartmentModel.updateOne(
      { _id: departmentId, isActive: true },
      { $inc: { organizationVersion: 1 } },
      { session }
    );
    if (result.modifiedCount !== 1) {
      throw new AppError(409, "Department changed; retry the request", "ORGANIZATION_CONFLICT");
    }
  };

  const assertNotLastActiveAdmin = async (user, changes, session) => {
    if (
      user.role !== "admin" ||
      !user.isActive ||
      (changes.role === undefined || changes.role === "admin") &&
        changes.isActive !== false
    ) {
      return;
    }

    const remaining = await UserModel.countDocuments({
      _id: { $ne: user._id },
      role: "admin",
      isActive: true
    }).session(session);
    if (remaining === 0) {
      throw new AppError(
        409,
        "The last active administrator cannot be deactivated or demoted",
        "LAST_ACTIVE_ADMIN"
      );
    }
  };

  const updateUserTransactionally = async (id, changes) => {
    return withTransaction(UserModel, async (session) => {
      const user = await UserModel.findById(id).session(session);
      if (!user) {
        throw new AppError(404, "User not found", "USER_NOT_FOUND");
      }

      if (Object.hasOwn(changes, "departmentId")) {
        await assertActiveDepartment(changes.departmentId, session);
      }
      const conflicts = await findConflictingTeamAssignments(user, changes, session);
      if (conflicts.length) {
        throw new AppError(
          409,
          `Resolve existing ${conflicts.join(", ")} before changing this user`,
          "ACTIVE_TEAM_ASSIGNMENT_CONFLICT",
          { assignments: conflicts }
        );
      }
      await assertNotLastActiveAdmin(user, changes, session);

      await UserModel.updateOne(
        { _id: user._id },
        { $inc: { organizationVersion: 1 } },
        { session }
      );
      Object.assign(user, changes);
      return user.save({ session });
    });
  };

  const safeUser = async (user, teams = []) =>
    (await decorateUsers([user], teams))[0];

  return {
    async list(requester, filters) {
      let teams = [];
      const query = {};
      if (requester.role !== "admin") {
        teams = await loadTeamScope(requester);
        const allowedIds = new Set([userId(requester)]);
        for (const team of teams) {
          allowedIds.add(idString(team.managerId));
          for (const memberId of team.memberIds ?? []) {
            allowedIds.add(idString(memberId));
          }
        }
        query._id = { $in: [...allowedIds] };
      }

      if (filters.role) query.role = filters.role;
      if (filters.status) query.isActive = filters.status === "active";
      if (filters.departmentId) query.departmentId = filters.departmentId;
      if (filters.search) {
        const search = new RegExp(escapeRegex(filters.search), "i");
        query.$or = [{ name: search }, { email: search }];
      }

      const [total, users] = await Promise.all([
        UserModel.countDocuments(query),
        UserModel.find(query)
          .select(safeUserFields)
          .sort({ name: 1, _id: 1 })
          .skip((filters.page - 1) * filters.limit)
          .limit(filters.limit)
          .lean()
      ]);
      if (requester.role === "admin") {
        teams = await loadTeamsForUsers(users);
      }
      return {
        users: await decorateUsers(users, teams),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit)
        }
      };
    },

    async getById(requester, id) {
      await ensureScopedRead(requester, id);
      const user = await asLeanQuery(UserModel.findById(id));
      if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
      return safeUser(
        user,
        requester.role === "admin" ? await loadTeamsFor(user) : await loadTeamScope(requester)
      );
    },

    async getSelf(requester) {
      const user = await asLeanQuery(UserModel.findById(userId(requester)));
      if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
      return safeUser(user, await loadTeamsFor(user));
    },

    async updateSelf(requester, changes) {
      const user = await UserModel.findById(userId(requester));
      if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
      Object.assign(user, changes);
      try {
        const savedUser = await user.save();
        return safeUser(savedUser, await loadTeamsFor(savedUser));
      } catch (error) {
        if (error?.code === 11000) {
          throw new AppError(409, "A user with this email already exists", "EMAIL_ALREADY_EXISTS");
        }
        throw error;
      }
    },

    async updateByAdmin(id, changes) {
      if (Object.hasOwn(changes, "role") || Object.hasOwn(changes, "departmentId")) {
        try {
          const updatedUser = await updateUserTransactionally(id, changes);
          return safeUser(updatedUser, await loadTeamsFor(updatedUser));
        } catch (error) {
          if (error?.code === 11000) {
            throw new AppError(409, "A user with this email already exists", "EMAIL_ALREADY_EXISTS");
          }
          throw error;
        }
      }

      const user = await UserModel.findById(id);
      if (!user) throw new AppError(404, "User not found", "USER_NOT_FOUND");
      Object.assign(user, changes);
      try {
        const updatedUser = await user.save();
        return safeUser(updatedUser, await loadTeamsFor(updatedUser));
      } catch (error) {
        if (error?.code === 11000) {
          throw new AppError(409, "A user with this email already exists", "EMAIL_ALREADY_EXISTS");
        }
        throw error;
      }
    },

    async setStatus(requester, id, isActive) {
      if (userId(requester) === String(id) && !isActive) {
        throw new AppError(409, "You cannot deactivate your own account", "SELF_DEACTIVATION");
      }
      return safeUser(await updateUserTransactionally(id, { isActive }));
    }
  };
};

export default createUserService;
