import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const lifecycleStates = ["planned", "active", "on_hold", "completed", "cancelled"];
const priorities = ["low", "medium", "high", "critical"];
const displayDate = (value) => value ? new Date(value).toISOString().slice(0, 10) : "";
const statusLabel = (value) => value.replaceAll("_", " ");

const ProjectDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const canManage = isAdmin || user.role === "manager";
  const [project, setProject] = useState(null);
  const [loadedId, setLoadedId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [managers, setManagers] = useState([]);
  const [form, setForm] = useState({
    name: "",
    description: "",
    departmentId: "",
    teamId: "",
    managerId: "",
    priority: "medium",
    startDate: "",
    dueDate: ""
  });
  const [nextStatus, setNextStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const applyProject = useCallback((result) => {
    setProject(result);
    setLoadedId(id);
    setForm({
      name: result.name,
      description: result.description ?? "",
      departmentId: result.department?.id ?? "",
      teamId: result.team?.id ?? "",
      managerId: result.manager?.id ?? "",
      priority: result.priority,
      startDate: displayDate(result.startDate),
      dueDate: displayDate(result.dueDate)
    });
    setNextStatus(result.status);
  }, [id]);
  const reload = async () => {
    const { project: result } = await organizationApi.projects.get(id);
    applyProject(result);
  };

  useEffect(() => {
    let active = true;
    organizationApi.projects.get(id)
      .then(({ project: result }) => {
        if (active) {
          applyProject(result);
          setError("");
        }
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applyProject, id]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([
      organizationApi.departments.list({ page: 1, limit: 100, status: "active" }),
      organizationApi.teams.list({ page: 1, limit: 100, status: "active" }),
      organizationApi.users.list({ page: 1, limit: 100, role: "manager", status: "active" })
    ])
      .then(([departmentResult, teamResult, managerResult]) => {
        if (!active) return;
        setDepartments(departmentResult.departments);
        setTeams(teamResult.teams);
        setManagers(managerResult.users);
      })
      .catch((requestError) => { if (active) setReferenceError(requestError.message); });
    return () => { active = false; };
  }, [isAdmin]);

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "departmentId" ? { teamId: "", managerId: "" } : {})
    }));
    setError("");
    setSuccess("");
  };
  const availableTeams = teams.filter(
    (team) => team.department?.id === form.departmentId
  );
  const availableManagers = managers.filter(
    (manager) => manager.department?.id === form.departmentId
  );

  const save = async (event) => {
    event.preventDefault();
    const changes = {
      name: form.name.trim(),
      description: form.description.trim(),
      priority: form.priority,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null
    };
    if (isAdmin) {
      changes.departmentId = form.departmentId;
      changes.teamId = form.teamId;
      changes.managerId = form.managerId;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.projects.update(id, changes);
      await reload();
      setSuccess("Project updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const updateStatus = async (event) => {
    event.preventDefault();
    if (nextStatus === project.status) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.projects.updateStatus(id, nextStatus);
      await reload();
      setSuccess("Project status updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const archive = async () => {
    if (!window.confirm(`Archive ${project.name}? The project record will be retained.`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.projects.archive(id);
      await reload();
      setSuccess("Project archived.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && loadedId !== id) {
    return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  }
  if (loading || loadedId !== id) {
    return <div className="dashboard-content"><p className="state-message" role="status">Loading project…</p></div>;
  }
  if (!project) return null;

  return (
    <div className="dashboard-content">
      <Link className="back-link" to="/projects">← Back to projects</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PROJECT DETAILS</p>
          <h1>{project.name}</h1>
          <p className="dashboard-description">{project.department?.name} · {project.team?.name}</p>
        </div>
        <div className="project-indicators">
          <span className={`status-pill status-${project.status}`}>{statusLabel(project.status)}</span>
          <span className={`priority-pill priority-${project.priority}`}>{project.priority} priority</span>
          {!project.isActive && <span className="status-pill status-inactive">Archived</span>}
        </div>
      </div>
      {error && <p className="inline-alert" role="alert">{error}</p>}
      {success && <p className="form-success" role="status">{success}</p>}
      {referenceError && isAdmin && <p className="field-hint" role="status">{referenceError}</p>}

      <div className="detail-grid project-detail-grid">
        <section className="panel-card">
          <div className="section-heading">
            <div><p className="eyebrow">PROJECT</p><h2>Overview</h2></div>
          </div>
          {canManage && project.isActive ? (
            <form className="stacked-form project-detail-form" onSubmit={save}>
              <label htmlFor="project-name">Name</label>
              <input id="project-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                minLength={2} maxLength={120} required />
              <label htmlFor="project-description">Description</label>
              <textarea id="project-description" value={form.description} maxLength={2000}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
              {isAdmin && (
                <>
                  <label htmlFor="project-department">Department</label>
                  <select id="project-department" name="departmentId" value={form.departmentId} onChange={updateForm} required>
                    {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                  </select>
                  <label htmlFor="project-team">Team</label>
                  <select id="project-team" name="teamId" value={form.teamId} onChange={updateForm} required>
                    <option value="">Select team</option>
                    {availableTeams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                  </select>
                  <label htmlFor="project-manager">Project manager</label>
                  <select id="project-manager" name="managerId" value={form.managerId} onChange={updateForm} required>
                    <option value="">Select manager</option>
                    {availableManagers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
                  </select>
                </>
              )}
              <label htmlFor="project-priority">Priority</label>
              <select id="project-priority" name="priority" value={form.priority} onChange={updateForm}>
                {priorities.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
              </select>
              <label htmlFor="project-start-date">Start date</label>
              <input id="project-start-date" type="date" value={form.startDate}
                onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))} />
              <label htmlFor="project-due-date">Due date</label>
              <input id="project-due-date" type="date" value={form.dueDate}
                onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} />
              <div className="button-row">
                <button className="primary-button" disabled={saving || Boolean(referenceError)}>
                  {saving ? "Saving…" : "Save changes"}
                </button>
                {isAdmin && <button className="danger-button" type="button" onClick={archive} disabled={saving}>
                  Archive project
                </button>}
              </div>
            </form>
          ) : (
            <div className="project-readonly-details">
              <p>{project.description || "No description provided."}</p>
              <dl>
                <dt>Priority</dt><dd>{project.priority}</dd>
                <dt>Start date</dt><dd>{project.startDate ? displayDate(project.startDate) : "Not set"}</dd>
                <dt>Due date</dt><dd>{project.dueDate ? displayDate(project.dueDate) : "Not set"}</dd>
                <dt>Project manager</dt><dd>{project.manager?.name ?? "Unassigned"}</dd>
              </dl>
            </div>
          )}
        </section>

        <section className="panel-card">
          <div className="section-heading">
            <div><p className="eyebrow">LIFECYCLE</p><h2>Status</h2></div>
          </div>
          {canManage && project.isActive ? (
            <form className="inline-assignment-form project-status-form" onSubmit={updateStatus}>
              <label htmlFor="project-status">Project status</label>
              <select id="project-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
                {lifecycleStates.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
              </select>
              <button className="secondary-button" disabled={saving || nextStatus === project.status}>Update status</button>
            </form>
          ) : <p className="detail-muted">This project is {statusLabel(project.status)}.</p>}
          <p className="field-hint project-status-hint">Only authorized project managers and administrators can change lifecycle status.</p>
        </section>
      </div>

      <section className="panel-card project-tasks-placeholder">
        <div className="section-heading">
          <div><p className="eyebrow">WORK BREAKDOWN</p><h2>Project tasks</h2></div>
        </div>
        {project.taskSummary ? (
          <div className="project-task-summary">
            <div><strong>{project.taskSummary.count}</strong><span>Eligible tasks</span></div>
            <div><strong>{project.taskSummary.completed}</strong><span>Completed</span></div>
            <div><strong>{project.taskSummary.completionPercent}%</strong><span>Completion</span></div>
            <Link className="secondary-button button-link" to="/tasks">Open task board</Link>
          </div>
        ) : <p className="detail-muted">Task summary is unavailable.</p>}
      </section>
    </div>
  );
};

export default ProjectDetailPage;
