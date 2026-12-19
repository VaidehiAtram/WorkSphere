import AppError from "../utils/AppError.js";
import withTransaction from "./withTransaction.js";
import { validateEffectiveProjectDates } from "../validators/projectValidators.js";

const idString = (value) => (value == null ? null : String(value._id ?? value));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const safeUserFields = "name email role isActive departmentId";
const openTasks = { isActive: true, status: { $nin: ["done", "cancelled"] } };

const toSafeProject = (project, department, team, manager, creator) => ({
  id: idString(project._id ?? project.id),
  name: project.name,
  description: project.description,
  department: department
    ? { id: idString(department._id), name: department.name, isActive: department.isActive }
    : null,
  team: team
    ? { id: idString(team._id), name: team.name, isActive: team.isActive }
    : null,
  manager: manager
    ? { id: idString(manager._id), name: manager.name, email: manager.email }
    : null,
  createdBy: creator ? { id: idString(creator._id), name: creator.name } : null,
  status: project.status,
  priority: project.priority,
  startDate: project.startDate,
  dueDate: project.dueDate,
  isActive: project.isActive,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt
});

const createProjectService = ({
  ProjectModel,
  DepartmentModel,
  TeamModel,
  UserModel,
  TaskModel
}) => {
  const projectById = async (id, session) => {
    let query = ProjectModel.findById(id);
    if (session) query = query.session(session);
    return query;
  };

  const loadRelated = async (project, session) => {
    let departments = DepartmentModel.findById(project.departmentId).select("name isActive");
    let teams = TeamModel.findById(project.teamId).select("name isActive");
    let users = UserModel.find({
      _id: { $in: [project.managerId, project.createdBy].filter(Boolean) }
    }).select(safeUserFields);
    if (session) {
      departments = departments.session(session);
      teams = teams.session(session);
      users = users.session(session);
    }
    let department;
    let team;
    let people;
    if (session) {
      department = await departments.lean();
      team = await teams.lean();
      people = await users.lean();
    } else {
      [department, team, people] = await Promise.all([
        departments.lean(),
        teams.lean(),
        users.lean()
      ]);
    }
    const byId = new Map(people.map((person) => [idString(person._id), person]));
    const result = toSafeProject(
      project,
      department,
      team,
      byId.get(idString(project.managerId)),
      byId.get(idString(project.createdBy))
    );
    if (TaskModel) {
      const base = {
        projectId: project._id ?? project.id,
        isActive: true,
        status: { $ne: "cancelled" }
      };
      const [count, completed] = await Promise.all([
        TaskModel.countDocuments(base),
        TaskModel.countDocuments({ ...base, status: "done" })
      ]);
      result.taskSummary = {
        count,
        completed,
        completionPercent: count ? Math.round((completed / count) * 1000) / 10 : 0
      };
    }
    return result;
  };
  const rejectOpenTasks = async (projectId, session) => {
    if (!TaskModel) return;
    const query = TaskModel.countDocuments({ projectId, ...openTasks });
    const count = await query.session(session);
    if (count) {
      throw new AppError(409, "Complete or cancel outstanding tasks before changing the project", "ACTIVE_TASKS_EXIST");
    }
  };

  const ensureReadable = async (requester, project) => {
    if (requester.role === "admin") return;
    if (!project.isActive) {
      throw new AppError(404, "Project not found", "PROJECT_NOT_FOUND");
    }
    const requesterId = idString(requester._id ?? requester.id);
    const team = await TeamModel.findOne({
      _id: project.teamId,
      isActive: true,
      departmentId: project.departmentId
    }).select("managerId memberIds").lean();
    const permitted = requester.role === "manager"
      ? idString(project.managerId) === requesterId && Boolean(team)
      : requester.role === "employee" &&
        Boolean(team?.memberIds?.some((memberId) => idString(memberId) === requesterId));
    if (!permitted) throw new AppError(404, "Project not found", "PROJECT_NOT_FOUND");
  };

  const touchReferences = async (references, session) => {
    const departmentIds = [...new Set(references.map((item) => idString(item.departmentId)).filter(Boolean))];
    const teamIds = [...new Set(references.map((item) => idString(item.teamId)).filter(Boolean))];
    const managerIds = [...new Set(references.map((item) => idString(item.managerId)).filter(Boolean))];
    if (departmentIds.length) {
      const result = await DepartmentModel.updateMany(
        { _id: { $in: departmentIds }, isActive: true },
        { $inc: { organizationVersion: 1 } },
        { session }
      );
      if (result.matchedCount !== departmentIds.length) {
        throw new AppError(409, "Department changed; retry the request", "ORGANIZATION_CONFLICT");
      }
    }
    if (teamIds.length) {
      const result = await TeamModel.updateMany(
        { _id: { $in: teamIds }, isActive: true },
        { $inc: { projectVersion: 1 } },
        { session }
      );
      if (result.matchedCount !== teamIds.length) {
        throw new AppError(409, "Team changed; retry the request", "ORGANIZATION_CONFLICT");
      }
    }
    if (managerIds.length) {
      const result = await UserModel.updateMany(
        { _id: { $in: managerIds }, isActive: true, role: "manager" },
        { $inc: { organizationVersion: 1 } },
        { session }
      );
      if (result.matchedCount !== managerIds.length) {
        throw new AppError(409, "Manager changed; retry the request", "ORGANIZATION_CONFLICT");
      }
    }
  };

  const validateReferences = async (departmentId, teamId, managerId, session) => {
    const department = await DepartmentModel.findById(departmentId).session(session).select("isActive");
    const team = await TeamModel.findById(teamId).session(session).select("departmentId isActive");
    const manager = await UserModel.findById(managerId).session(session).select("role isActive departmentId");
    if (!department?.isActive) {
      throw new AppError(400, "Department must exist and be active", "INVALID_DEPARTMENT");
    }
    if (
      !team?.isActive ||
      idString(team.departmentId) !== idString(departmentId)
    ) {
      throw new AppError(400, "Team must be active and belong to the selected department", "INVALID_PROJECT_TEAM");
    }
    if (
      !manager?.isActive ||
      manager.role !== "manager" ||
      idString(manager.departmentId) !== idString(departmentId)
    ) {
      throw new AppError(400, "Project manager must be active and belong to the selected department", "INVALID_PROJECT_MANAGER");
    }
  };

  const rejectDuplicate = (error) => {
    if (error?.code === 11000) {
      throw new AppError(409, "A project with this name already exists", "PROJECT_EXISTS");
    }
    throw error;
  };

  const getAdminProject = async (id, session) => {
    const project = await projectById(id, session);
    if (!project) throw new AppError(404, "Project not found", "PROJECT_NOT_FOUND");
    return project;
  };

  return {
    async list(requester, filters) {
      const query = {};
      if (requester.role !== "admin") query.isActive = true;
      else if (filters.isActive) query.isActive = filters.isActive === "active";
      if (requester.role === "manager") {
        query.managerId = requester._id ?? requester.id;
        query.teamId = {
          $in: (await TeamModel.find({
            isActive: true
          }).distinct("_id"))
        };
      } else if (requester.role === "employee") {
        query.teamId = {
          $in: await TeamModel.find({
            isActive: true,
            memberIds: requester._id ?? requester.id
          }).distinct("_id")
        };
      }
      if (filters.status) query.status = filters.status;
      if (filters.priority) query.priority = filters.priority;
      if (filters.departmentId) query.departmentId = filters.departmentId;
      if (filters.teamId) query.teamId = filters.teamId;
      if (filters.managerId && requester.role === "admin") query.managerId = filters.managerId;
      if (filters.search) query.name = new RegExp(escapeRegex(filters.search), "i");

      const [total, projects] = await Promise.all([
        ProjectModel.countDocuments(query),
        ProjectModel.find(query)
          .sort({ createdAt: -1, _id: 1 })
          .skip((filters.page - 1) * filters.limit)
          .limit(filters.limit)
          .lean()
      ]);
      return {
        projects: await Promise.all(projects.map((project) => loadRelated(project))),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit)
        }
      };
    },

    async getById(requester, id) {
      const project = await getAdminProject(id);
      await ensureReadable(requester, project);
      return loadRelated(project);
    },

    async create(requester, input, createdBy) {
      const isAdmin = requester.role === "admin";
      const departmentId = input.departmentId;
      const teamId = input.teamId;
      const managerId = isAdmin ? input.managerId : idString(requester._id ?? requester.id);
      if (!managerId) throw new AppError(400, "A project manager is required", "INVALID_PROJECT_MANAGER");
      if (!isAdmin && input.managerId && idString(input.managerId) !== managerId) {
        throw new AppError(403, "Managers cannot assign another project manager", "FORBIDDEN");
      }

      try {
        const created = await withTransaction(ProjectModel, async (session) => {
          await validateReferences(departmentId, teamId, managerId, session);
          const team = await TeamModel.findById(teamId).session(session).select("managerId");
          if (!isAdmin && idString(team?.managerId) !== managerId) {
            throw new AppError(403, "Projects may only be created for teams you manage", "FORBIDDEN");
          }
          await touchReferences([{ departmentId, teamId, managerId }], session);
          const [project] = await ProjectModel.create([{
            ...input,
            departmentId,
            teamId,
            managerId,
            createdBy
          }], { session });
          return project;
        });
        return this.getById({ role: "admin" }, idString(created._id));
      } catch (error) {
        rejectDuplicate(error);
      }
    },

    async update(requester, id, changes) {
      const isAdmin = requester.role === "admin";
      if (requester.role === "employee") {
        throw new AppError(403, "Employees cannot edit projects", "FORBIDDEN");
      }
      try {
        const updated = await withTransaction(ProjectModel, async (session) => {
          const project = await getAdminProject(id, session);
          if (!project.isActive) throw new AppError(404, "Active project not found", "PROJECT_NOT_FOUND");
          if (!isAdmin) {
            await ensureReadable(requester, project);
            if (["departmentId", "teamId", "managerId"].some((key) => Object.hasOwn(changes, key))) {
              throw new AppError(403, "Managers cannot change project ownership or organization", "FORBIDDEN");
            }
          }
          if (!validateEffectiveProjectDates(changes, project)) {
            throw new AppError(400, "Due date must be on or after the start date", "INVALID_PROJECT_DATES");
          }
          const next = {
            departmentId: changes.departmentId ?? idString(project.departmentId),
            teamId: changes.teamId ?? idString(project.teamId),
            managerId: changes.managerId ?? idString(project.managerId)
          };
          if (isAdmin && (changes.departmentId || changes.teamId || changes.managerId)) {
            if (changes.departmentId || changes.teamId) await rejectOpenTasks(project._id, session);
            await validateReferences(next.departmentId, next.teamId, next.managerId, session);
            await touchReferences([
              {
                departmentId: project.departmentId,
                teamId: project.teamId,
                managerId: project.managerId
              },
              next
            ], session);
          }
          Object.assign(project, changes);
          return project.save({ session });
        });
        return loadRelated(updated);
      } catch (error) {
        rejectDuplicate(error);
      }
    },

    async updateStatus(requester, id, status) {
      if (requester.role === "employee") {
        throw new AppError(403, "Employees cannot update project status", "FORBIDDEN");
      }
      const project = await getAdminProject(id);
      if (!project.isActive) throw new AppError(404, "Active project not found", "PROJECT_NOT_FOUND");
      if (requester.role !== "admin") await ensureReadable(requester, project);
      project.status = status;
      return loadRelated(await project.save());
    },

    async archive(id) {
      const updated = await withTransaction(ProjectModel, async (session) => {
        const project = await getAdminProject(id, session);
        if (!project.isActive) return project;
        await rejectOpenTasks(project._id, session);
        await touchReferences([{
          departmentId: project.departmentId,
          teamId: project.teamId,
          managerId: project.managerId
        }], session);
        project.isActive = false;
        return project.save({ session });
      });
      return loadRelated(updated);
    }
  };
};

export default createProjectService;
