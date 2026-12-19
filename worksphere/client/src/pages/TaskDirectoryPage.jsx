import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const statuses = ["todo", "in_progress", "in_review", "blocked", "done", "cancelled"];
const priorities = ["low", "medium", "high", "critical"];
const label = (value) => value.replaceAll("_", " ");
const initialForm = { title: "", description: "", projectId: "", assigneeId: "", priority: "medium", dueDate: "" };

const TaskDirectoryPage = ({ mine = false }) => {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const canManage = isAdmin || user.role === "manager";
  const [filters, setFilters] = useState({ page: 1, limit: 50, search: "", status: "", priority: "", projectId: "", overdue: "" });
  const [filterForm, setFilterForm] = useState(filters);
  const [tasks, setTasks] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [createForm, setCreateForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [success, setSuccess] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const request = mine ? organizationApi.tasks.listMine(filters) : organizationApi.tasks.list(filters);
    request.then((result) => {
      if (!active) return;
      setTasks(result.tasks);
      setPagination(result.pagination);
      setError("");
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, mine, reload]);

  useEffect(() => {
    let active = true;
    organizationApi.projects.list({ page: 1, limit: 100 }).then((projectResult) => {
      if (!active) return;
      setProjects(projectResult.projects.filter((project) => project.isActive));
    }).catch((requestError) => {
      if (active) setReferenceError(requestError.message);
    });
    return () => { active = false; };
  }, [canManage]);

  useEffect(() => {
    const project = projects.find((item) => item.id === createForm.projectId);
    if (!canManage || !project?.team?.id) {
      setEmployees([]);
      return undefined;
    }
    let active = true;
    organizationApi.teams.get(project.team.id)
      .then(({ team }) => {
        if (active) setEmployees(team.members.filter((member) => member.isActive && member.role === "employee"));
      })
      .catch((requestError) => { if (active) setReferenceError(requestError.message); });
    return () => { active = false; };
  }, [canManage, createForm.projectId, projects]);

  const groups = useMemo(() => statuses.map((status) => ({
    status,
    tasks: tasks.filter((task) => task.status === status)
  })), [tasks]);
  const updateFilter = (event) => {
    setFilterForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };
  const applyFilters = (event) => {
    event.preventDefault();
    setLoading(true);
    setFilters({ ...filterForm, page: 1, limit: 50 });
  };
  const updateCreate = (event) => {
    setCreateForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  };
  const create = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.tasks.create({
        title: createForm.title.trim(),
        description: createForm.description.trim(),
        projectId: createForm.projectId,
        assigneeId: createForm.assigneeId,
        priority: createForm.priority,
        ...(createForm.dueDate ? { dueDate: createForm.dueDate } : {})
      });
      setCreateForm(initialForm);
      setSuccess("Task created.");
      setLoading(true);
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const changeStatus = async (task, status) => {
    let blockedReason;
    if (status === "blocked") {
      blockedReason = window.prompt("Why is this task blocked?");
      if (!blockedReason?.trim()) return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.tasks.updateStatus(task.id, status, blockedReason);
      setSuccess(`Task moved to ${label(status)}.`);
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const optionsFor = (task) => {
    if (isAdmin) return statuses;
    if (user.role === "manager") {
      return ({
        todo: ["in_progress", "blocked", "cancelled"],
        in_progress: ["todo", "blocked", "cancelled"],
        blocked: ["todo", "in_progress", "cancelled"],
        in_review: ["in_progress", "done", "cancelled"]
      })[task.status] ?? [];
    }
    return ({
      todo: ["in_progress"],
      in_progress: ["blocked", "in_review"],
      blocked: ["in_progress"]
    })[task.status] ?? [];
  };

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORK MANAGEMENT</p>
          <h1>{mine ? "My Tasks" : "Task Board"}</h1>
          <p className="dashboard-description">{mine
            ? "Work assigned to you, grouped by status."
            : "Track work by status across the projects you can access."}</p>
        </div>
      </div>
      {canManage && !mine && (
        <form className="panel-card inline-create-form" onSubmit={create}>
          <h2>Create a task</h2>
          <div className="form-grid">
            <label>Title<input name="title" value={createForm.title} onChange={updateCreate} minLength={2} maxLength={160} required /></label>
            <label>Description<input name="description" value={createForm.description} onChange={updateCreate} maxLength={4000} /></label>
            <label>Project<select name="projectId" value={createForm.projectId} onChange={updateCreate} required>
              <option value="">Select project</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select></label>
            <label>Assignee<select name="assigneeId" value={createForm.assigneeId} onChange={updateCreate} required>
              <option value="">Select employee</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select></label>
            <label>Priority<select name="priority" value={createForm.priority} onChange={updateCreate}>
              {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select></label>
            <label>Due date<input name="dueDate" type="date" value={createForm.dueDate} onChange={updateCreate} /></label>
          </div>
          {referenceError && <p className="field-hint" role="status">{referenceError}</p>}
          {error && <p className="inline-alert" role="alert">{error}</p>}
          {success && <p className="form-success" role="status">{success}</p>}
          <button className="primary-button" disabled={saving || Boolean(referenceError)}>{saving ? "Creating…" : "Create task"}</button>
        </form>
      )}

      <form className="filter-bar task-filter-bar" onSubmit={applyFilters}>
        <label className="filter-search">Search<input name="search" value={filterForm.search} onChange={updateFilter} placeholder="Task title" /></label>
        <label>Status<select name="status" value={filterForm.status} onChange={updateFilter}>
          <option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}
        </select></label>
        <label>Priority<select name="priority" value={filterForm.priority} onChange={updateFilter}>
          <option value="">All priorities</option>{priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
        </select></label>
        <label>Project<select name="projectId" value={filterForm.projectId} onChange={updateFilter}>
          <option value="">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label>
        <label>Deadline<select name="overdue" value={filterForm.overdue} onChange={updateFilter}>
          <option value="">Any deadline</option><option value="true">Overdue</option><option value="false">Not overdue</option>
        </select></label>
        <button className="secondary-button">Apply filters</button>
      </form>
      {error && <p className="inline-alert" role="alert">{error}</p>}
      {success && !canManage && <p className="form-success" role="status">{success}</p>}
      {loading && <p className="state-message" role="status">Loading tasks…</p>}
      {!loading && !error && tasks.length === 0 && <div className="empty-state">No tasks match these filters.</div>}
      {!loading && !error && tasks.length > 0 && (
        <>
          <div className="kanban-board">
            {groups.map(({ status, tasks: columnTasks }) => (
              <section className="kanban-column" key={status}>
                <header><h2>{label(status)}</h2><span>{columnTasks.length}</span></header>
                {columnTasks.map((task) => {
                  const transitions = optionsFor(task).filter((value) => value !== task.status);
                  return (
                    <article className="task-card" key={task.id}>
                      <Link to={`/tasks/${task.id}`}><strong>{task.title}</strong></Link>
                      <p>{task.project?.name ?? "Project"}</p>
                      <div className="task-card-badges">
                        <span className={`priority-pill priority-${task.priority}`}>{task.priority}</span>
                        {task.isOverdue && <span className="overdue-pill">Overdue</span>}
                      </div>
                      <small>{mine ? `Due ${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "date not set"}` : task.assignee?.name}</small>
                      {transitions.length > 0 && (
                        <label className="task-status-control">Move to
                          <select value="" disabled={saving} onChange={(event) => {
                            if (event.target.value) changeStatus(task, event.target.value);
                          }}>
                            <option value="">Choose status</option>
                            {transitions.map((next) => <option key={next} value={next}>{label(next)}</option>)}
                          </select>
                        </label>
                      )}
                    </article>
                  );
                })}
              </section>
            ))}
          </div>
          {pagination && <div className="pagination">
            <span>{pagination.total} tasks</span><div>
              <button className="secondary-button" disabled={filters.page <= 1 || loading}
                onClick={() => { setLoading(true); setFilters((current) => ({ ...current, page: current.page - 1 })); }}>Previous</button>
              <span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
              <button className="secondary-button" disabled={filters.page >= pagination.totalPages || loading}
                onClick={() => { setLoading(true); setFilters((current) => ({ ...current, page: current.page + 1 })); }}>Next</button>
            </div>
          </div>}
        </>
      )}
    </div>
  );
};

export default TaskDirectoryPage;
