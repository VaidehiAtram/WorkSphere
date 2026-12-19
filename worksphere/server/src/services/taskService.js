import AppError from "../utils/AppError.js";
import withTransaction from "./withTransaction.js";

const idString = (value) => (value == null ? null : String(value._id ?? value));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const terminal = ["done", "cancelled"];
const openTaskFilter = { isActive: true, status: { $nin: terminal } };

const createTaskService = ({ TaskModel, ProjectModel, TeamModel, UserModel }) => {
  const getTask = async (id, session) => {
    let query = TaskModel.findById(id);
    if (session) query = query.session(session);
    const task = await query;
    if (!task) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    return task;
  };
  const getProject = async (id, session) => {
    let query = ProjectModel.findById(id);
    if (session) query = query.session(session);
    const project = await query;
    if (!project || !project.isActive) throw new AppError(400, "Project must be active", "INVALID_PROJECT");
    return project;
  };
  const getScope = async (project, session) => {
    let query = TeamModel.findById(project.teamId);
    if (session) query = query.session(session);
    const team = await query;
    if (!team || !team.isActive || idString(team.departmentId) !== idString(project.departmentId)) {
      throw new AppError(409, "Project team is no longer active", "INVALID_PROJECT_TEAM");
    }
    return team;
  };
  const validateAssignee = async (project, team, assigneeId, session) => {
    let query = UserModel.findById(assigneeId);
    if (session) query = query.session(session);
    const user = await query;
    if (!user || !user.isActive || user.role !== "employee" ||
      idString(user.departmentId) !== idString(project.departmentId) ||
      !(team.memberIds ?? []).some((id) => idString(id) === idString(assigneeId))) {
      throw new AppError(400, "Assignee must be an active employee in the project team", "INVALID_TASK_ASSIGNEE");
    }
    return user;
  };
  const ensureProjectAccess = (requester, project) => {
    if (requester.role !== "admin" &&
      !(requester.role === "manager" && idString(project.managerId) === idString(requester))) {
      throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    }
  };
  const ensureTaskAccess = async (requester, task, session) => {
    if (!task.isActive) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    let projectQuery = ProjectModel.findById(task.projectId);
    if (session) projectQuery = projectQuery.session(session);
    const project = await projectQuery;
    if (!project || !project.isActive) throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    if (requester.role === "admin") return project;
    if (requester.role === "manager" && idString(project.managerId) === idString(requester)) return project;
    if (requester.role === "employee" && idString(task.assigneeId) === idString(requester)) return project;
    throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
  };
  const touchReferences = async (project, team, assigneeId, session) => {
    const projectResult = await ProjectModel.updateOne(
      { _id: project._id, isActive: true },
      { $inc: { taskVersion: 1 } },
      { session }
    );
    if (projectResult.matchedCount !== 1) throw new AppError(409, "Project changed; retry", "ORGANIZATION_CONFLICT");
    const teamResult = await TeamModel.updateOne(
      { _id: team._id, isActive: true },
      { $inc: { taskVersion: 1 } },
      { session }
    );
    if (teamResult.matchedCount !== 1) throw new AppError(409, "Team changed; retry", "ORGANIZATION_CONFLICT");
    const userResult = await UserModel.updateOne(
      { _id: assigneeId, role: "employee", isActive: true },
      { $inc: { organizationVersion: 1 } },
      { session }
    );
    if (userResult.matchedCount !== 1) throw new AppError(409, "Assignee changed; retry", "ORGANIZATION_CONFLICT");
  };
  const safeTask = async (task, project) => {
    const [team, assignee, creator] = await Promise.all([
      TeamModel.findById(project.teamId).select("name").lean(),
      UserModel.findById(task.assigneeId).select("name email role").lean(),
      UserModel.findById(task.createdBy).select("name").lean()
    ]);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const isOverdue = Boolean(task.isActive && task.dueDate &&
      task.dueDate < today && !terminal.includes(task.status));
    return {
      id: idString(task._id ?? task.id),
      title: task.title,
      description: task.description,
      project: { id: idString(project._id), name: project.name },
      team: team ? { id: idString(project.teamId), name: team.name } : null,
      assignee: assignee ? { id: idString(assignee._id), name: assignee.name, email: assignee.email } : null,
      createdBy: creator ? { id: idString(creator._id), name: creator.name } : null,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
      blockedReason: task.blockedReason,
      isActive: task.isActive,
      isOverdue,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt
    };
  };
  const queryForRequester = async (requester) => {
    if (requester.role === "admin") return {};
    if (requester.role === "employee") return { assigneeId: requester._id ?? requester.id };
    const projects = await ProjectModel.find({
      managerId: requester._id ?? requester.id,
      isActive: true
    }).distinct("_id");
    return { projectId: { $in: projects } };
  };

  const transitionAllowed = (role, current, next) => {
    if (role === "admin") return true;
    if (role === "employee") {
      return ({
        todo: ["in_progress"],
        in_progress: ["blocked", "in_review"],
        blocked: ["in_progress"]
      })[current]?.includes(next) ?? false;
    }
    return ({
      todo: ["in_progress", "blocked", "cancelled"],
      in_progress: ["todo", "blocked", "cancelled"],
      blocked: ["todo", "in_progress", "cancelled"],
      in_review: ["in_progress", "done", "cancelled"]
    })[current]?.includes(next) ?? false;
  };

  return {
    async list(requester, filters, mine = false) {
      const query = { isActive: true, ...(await queryForRequester(requester)) };
      if (mine && requester.role === "employee") query.assigneeId = requester._id ?? requester.id;
      if (filters.status) query.status = filters.status;
      if (filters.priority) query.priority = filters.priority;
      if (filters.projectId) query.projectId = filters.projectId;
      if (filters.assigneeId && requester.role !== "employee") query.assigneeId = filters.assigneeId;
      if (filters.search) query.title = new RegExp(escapeRegex(filters.search), "i");
      if (filters.overdue === "true" || filters.overdue === "false") {
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        const overdueQuery = { dueDate: filters.overdue === "true" ? { $lt: today } : { $gte: today } };
        Object.assign(query, overdueQuery);
        if (filters.overdue === "true" && (!filters.status || terminal.includes(filters.status))) {
          query.status = filters.status ? { $in: [] } : { $nin: terminal };
        }
      }
      const [total, tasks] = await Promise.all([
        TaskModel.countDocuments(query),
        TaskModel.find(query).sort({ dueDate: 1, createdAt: -1 }).skip((filters.page - 1) * filters.limit).limit(filters.limit).lean()
      ]);
      const projects = await ProjectModel.find({ _id: { $in: tasks.map((task) => task.projectId) } }).lean();
      const projectById = new Map(projects.map((project) => [idString(project._id), project]));
      return {
        tasks: await Promise.all(tasks.filter((task) => projectById.has(idString(task.projectId)))
          .map((task) => safeTask(task, projectById.get(idString(task.projectId))))),
        pagination: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) }
      };
    },
    async getById(requester, id) {
      const task = await getTask(id);
      const project = await ensureTaskAccess(requester, task);
      return safeTask(task, project);
    },
    async create(requester, input, createdBy) {
      return withTransaction(TaskModel, async (session) => {
        const project = await getProject(input.projectId, session);
        ensureProjectAccess(requester, project);
        const team = await getScope(project, session);
        await validateAssignee(project, team, input.assigneeId, session);
        await touchReferences(project, team, input.assigneeId, session);
        const [task] = await TaskModel.create([{
          ...input,
          status: "todo",
          createdBy
        }], { session });
        return safeTask(task, project);
      });
    },
    async update(requester, id, changes) {
      return withTransaction(TaskModel, async (session) => {
        const task = await getTask(id, session);
        const project = await ensureTaskAccess(requester, task, session);
        if (requester.role === "employee") throw new AppError(403, "Employees cannot edit task details", "FORBIDDEN");
        const team = await getScope(project, session);
        await touchReferences(project, team, task.assigneeId, session);
        Object.assign(task, changes);
        await task.save({ session });
        return safeTask(task, project);
      });
    },
    async assign(requester, id, assigneeId) {
      return withTransaction(TaskModel, async (session) => {
        const task = await getTask(id, session);
        const project = await ensureTaskAccess(requester, task, session);
        if (requester.role === "employee") throw new AppError(403, "Employees cannot reassign tasks", "FORBIDDEN");
        const team = await getScope(project, session);
        await validateAssignee(project, team, assigneeId, session);
        await touchReferences(project, team, task.assigneeId, session);
        await touchReferences(project, team, assigneeId, session);
        task.assigneeId = assigneeId;
        await task.save({ session });
        return safeTask(task, project);
      });
    },
    async updateStatus(requester, id, status, blockedReason) {
      return withTransaction(TaskModel, async (session) => {
        const task = await getTask(id, session);
        const project = await ensureTaskAccess(requester, task, session);
        if (!transitionAllowed(requester.role, task.status, status)) {
          throw new AppError(409, "Task status transition is not allowed", "INVALID_TASK_TRANSITION");
        }
        if (status === "blocked" && !blockedReason?.trim()) {
          throw new AppError(400, "A blocked reason is required", "BLOCKED_REASON_REQUIRED");
        }
        const team = await getScope(project, session);
        await touchReferences(project, team, task.assigneeId, session);
        task.status = status;
        task.blockedReason = status === "blocked" ? blockedReason.trim() : "";
        await task.save({ session });
        return safeTask(task, project);
      });
    },
    async archive(requester, id) {
      return withTransaction(TaskModel, async (session) => {
        const task = await getTask(id, session);
        const project = await ensureTaskAccess(requester, task, session);
        if (requester.role === "employee") throw new AppError(403, "Employees cannot archive tasks", "FORBIDDEN");
        const team = await getScope(project, session);
        await touchReferences(project, team, task.assigneeId, session);
        task.isActive = false;
        await task.save({ session });
        return safeTask(task, project);
      });
    }
  };
};

export default createTaskService;
