import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const statuses = ["todo", "in_progress", "in_review", "blocked", "done", "cancelled"];
const priorities = ["low", "medium", "high", "critical"];
const label = (value) => value.replaceAll("_", " ");
const dateValue = (value) => value ? new Date(value).toISOString().slice(0, 10) : "";

const TaskDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const canManage = user.role === "admin" || user.role === "manager";
  const [task, setTask] = useState(null);
  const [loadedId, setLoadedId] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState({ title: "", description: "", priority: "medium", dueDate: "" });
  const [assigneeId, setAssigneeId] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const load = useCallback(async () => {
    const { task: result } = await organizationApi.tasks.get(id);
    setTask(result);
    setLoadedId(id);
    setForm({
      title: result.title,
      description: result.description ?? "",
      priority: result.priority,
      dueDate: dateValue(result.dueDate)
    });
    setAssigneeId(result.assignee?.id ?? "");
    setNextStatus(result.status);
  }, [id]);

  useEffect(() => {
    let active = true;
    organizationApi.tasks.get(id).then(({ task: result }) => {
      if (!active) return;
      setTask(result);
      setLoadedId(id);
      setForm({
        title: result.title,
        description: result.description ?? "",
        priority: result.priority,
        dueDate: dateValue(result.dueDate)
      });
      setAssigneeId(result.assignee?.id ?? "");
      setNextStatus(result.status);
      setError("");
    }).catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!canManage || !task?.team?.id) return undefined;
    let active = true;
    organizationApi.teams.get(task.team.id)
      .then(({ team }) => {
        if (active) setEmployees(team.members.filter((member) => member.isActive && member.role === "employee"));
      })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [canManage, task?.team?.id]);

  const updateStatus = async (event) => {
    event.preventDefault();
    if (nextStatus === task.status) return;
    let blockedReason;
    if (nextStatus === "blocked") {
      blockedReason = window.prompt("Why is this task blocked?");
      if (!blockedReason?.trim()) return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.tasks.updateStatus(id, nextStatus, blockedReason);
      await load();
      setSuccess(`Task moved to ${label(nextStatus)}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.tasks.update(id, {
        title: form.title.trim(),
        description: form.description.trim(),
        priority: form.priority,
        dueDate: form.dueDate || null
      });
      await load();
      setSuccess("Task details updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const assign = async (event) => {
    event.preventDefault();
    if (!assigneeId || assigneeId === task.assignee?.id) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.tasks.assign(id, assigneeId);
      await load();
      setSuccess("Task reassigned.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const archive = async () => {
    if (!window.confirm(`Archive ${task.title}? The task record will be retained.`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.tasks.archive(id);
      await load();
      setSuccess("Task archived.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && loadedId !== id) return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  if (loading || loadedId !== id) return <div className="dashboard-content"><p className="state-message" role="status">Loading task…</p></div>;
  if (!task) return null;
  const transitionOptions = user.role === "admin" ? statuses : user.role === "manager"
    ? ({
      todo: ["in_progress", "blocked", "cancelled"],
      in_progress: ["todo", "blocked", "cancelled"],
      blocked: ["todo", "in_progress", "cancelled"],
      in_review: ["in_progress", "done", "cancelled"]
    })[task.status] ?? []
    : ({
      todo: ["in_progress"],
      in_progress: ["blocked", "in_review"],
      blocked: ["in_progress"]
    })[task.status] ?? [];

  return (
    <div className="dashboard-content">
      <Link className="back-link" to={user.role === "employee" ? "/tasks/my" : "/tasks"}>← Back to tasks</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TASK DETAILS</p><h1>{task.title}</h1>
          <p className="dashboard-description">{task.project?.name} · {task.assignee?.name}</p>
        </div>
        <div className="task-card-badges">
          <span className={`status-pill status-${task.status}`}>{label(task.status)}</span>
          <span className={`priority-pill priority-${task.priority}`}>{task.priority}</span>
          {task.isOverdue && <span className="overdue-pill">Overdue</span>}
          {!task.isActive && <span className="status-pill status-inactive">Archived</span>}
        </div>
      </div>
      {error && <p className="inline-alert" role="alert">{error}</p>}
      {success && <p className="form-success" role="status">{success}</p>}
      <div className="detail-grid task-detail-grid">
        <section className="panel-card">
          <div className="section-heading"><div><p className="eyebrow">WORK ITEM</p><h2>Details</h2></div></div>
          {canManage && task.isActive ? (
            <form className="stacked-form task-detail-form" onSubmit={save}>
              <label htmlFor="task-title">Title</label>
              <input id="task-title" value={form.title} maxLength={160} minLength={2}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required />
              <label htmlFor="task-description">Description</label>
              <textarea id="task-description" value={form.description} maxLength={4000}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
              <label htmlFor="task-priority">Priority</label>
              <select id="task-priority" value={form.priority}
                onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}>
                {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
              </select>
              <label htmlFor="task-due-date">Due date</label>
              <input id="task-due-date" type="date" value={form.dueDate}
                onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} />
              <div className="button-row">
                <button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save details"}</button>
                <button className="danger-button" type="button" disabled={saving} onClick={archive}>Archive task</button>
              </div>
            </form>
          ) : (
            <div className="project-readonly-details">
              <p>{task.description || "No description provided."}</p>
              <dl><dt>Due date</dt><dd>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : "Not set"}</dd>
                <dt>Blocked reason</dt><dd>{task.blockedReason || "None"}</dd>
                <dt>Created by</dt><dd>{task.createdBy?.name ?? "Unknown"}</dd></dl>
            </div>
          )}
        </section>
        <section className="panel-card">
          <div className="section-heading"><div><p className="eyebrow">WORKFLOW</p><h2>Assignment and status</h2></div></div>
          {canManage && task.isActive && (
            <form className="inline-assignment-form task-assignment-form" onSubmit={assign}>
              <label htmlFor="task-assignee">Assignee</label>
              <select id="task-assignee" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
                {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
              </select>
              <button className="secondary-button" disabled={saving || assigneeId === task.assignee?.id}>Reassign task</button>
            </form>
          )}
          {task.isActive && transitionOptions.length > 0 && (
            <form className="inline-assignment-form task-assignment-form" onSubmit={updateStatus}>
              <label htmlFor="task-status">Change status</label>
              <select id="task-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
                <option value={task.status}>{label(task.status)}</option>
                {transitionOptions.filter((status) => status !== task.status).map((status) =>
                  <option key={status} value={status}>{label(status)}</option>)}
              </select>
              <button className="secondary-button" disabled={saving || nextStatus === task.status}>Update status</button>
            </form>
          )}
          {!canManage && <p className="field-hint">You can update status only on tasks assigned to you. Review decisions are made by a manager.</p>}
        </section>
      </div>
    </div>
  );
};

export default TaskDetailPage;
