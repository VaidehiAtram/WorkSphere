import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const initialProjectForm = {
  name: "",
  description: "",
  departmentId: "",
  teamId: "",
  managerId: "",
  priority: "medium",
  startDate: "",
  dueDate: ""
};

const statusLabel = (status) => status.replaceAll("_", " ");

const ProjectDirectoryPage = () => {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const canCreate = isAdmin || user.role === "manager";
  const [filters, setFilters] = useState({
    page: 1,
    limit: 25,
    search: "",
    status: "",
    priority: "",
    departmentId: "",
    teamId: "",
    managerId: "",
    isActive: "active"
  });
  const [filterForm, setFilterForm] = useState(filters);
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [managers, setManagers] = useState([]);
  const [createForm, setCreateForm] = useState(initialProjectForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    organizationApi.projects.list(filters)
      .then((result) => {
        if (!active) return;
        setProjects(result.projects);
        setPagination(result.pagination);
        setListError("");
      })
      .catch((error) => { if (active) setListError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, reload]);

  useEffect(() => {
    let active = true;
    const requests = [
      organizationApi.departments.list({ page: 1, limit: 100, status: "active" }),
      organizationApi.teams.list({ page: 1, limit: 100, status: "active" }),
      isAdmin
        ? organizationApi.users.list({ page: 1, limit: 100, role: "manager", status: "active" })
        : Promise.resolve({ users: [] })
    ];
    Promise.all(requests)
      .then(([departmentResult, teamResult, managerResult]) => {
        if (!active) return;
        setDepartments(departmentResult.departments);
        setTeams(teamResult.teams);
        setManagers(managerResult.users);
        setReferenceError("");
      })
      .catch((error) => { if (active) setReferenceError(error.message); });
    return () => { active = false; };
  }, [isAdmin]);

  const createTeams = useMemo(() => {
    if (!isAdmin) return teams.filter(
      (team) => team.manager?.id === user.id
    );
    return teams.filter((team) =>
      !createForm.departmentId || team.department?.id === createForm.departmentId
    );
  }, [createForm.departmentId, isAdmin, teams, user.id]);
  const filterTeams = useMemo(() => (
    filterForm.departmentId
      ? teams.filter((team) => team.department?.id === filterForm.departmentId)
      : teams
  ), [filterForm.departmentId, teams]);
  const createManagers = managers.filter(
    (manager) => manager.department?.id === createForm.departmentId
  );

  const updateFilterForm = (event) => {
    const { name, value } = event.target;
    setFilterForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "departmentId" ? { teamId: "" } : {})
    }));
  };
  const applyFilters = (event) => {
    event.preventDefault();
    setLoading(true);
    setFilters({ ...filterForm, page: 1, limit: 25 });
  };
  const updateCreateForm = (event) => {
    const { name, value } = event.target;
    setCreateForm((current) => {
      if (name === "departmentId") return { ...current, departmentId: value, teamId: "", managerId: "" };
      if (name === "teamId" && !isAdmin) {
        const team = teams.find((item) => item.id === value);
        return { ...current, teamId: value, departmentId: team?.department?.id ?? "" };
      }
      return { ...current, [name]: value };
    });
    setFormError("");
  };
  const create = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    setSuccess("");
    const input = {
      name: createForm.name.trim(),
      description: createForm.description.trim(),
      departmentId: createForm.departmentId,
      teamId: createForm.teamId,
      priority: createForm.priority,
      ...(isAdmin ? { managerId: createForm.managerId } : {}),
      ...(createForm.startDate ? { startDate: createForm.startDate } : {}),
      ...(createForm.dueDate ? { dueDate: createForm.dueDate } : {})
    };
    try {
      await organizationApi.projects.create(input);
      setCreateForm(initialProjectForm);
      setSuccess("Project created.");
      setLoading(true);
      setReload((value) => value + 1);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  };
  const changePage = (page) => {
    setLoading(true);
    setFilters((current) => ({ ...current, page }));
  };

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">DELIVERY</p>
          <h1>Projects</h1>
          <p className="dashboard-description">
            {isAdmin ? "Manage projects across your organization." : "Projects connected to your teams."}
          </p>
        </div>
      </div>

      {canCreate && (
        <form className="panel-card inline-create-form project-form" onSubmit={create}>
          <h2>Create a project</h2>
          <div className="form-grid">
            <label>Project name<input name="name" value={createForm.name} onChange={updateCreateForm}
              minLength={2} maxLength={120} required /></label>
            <label>Description<input name="description" value={createForm.description} onChange={updateCreateForm}
              maxLength={2000} /></label>
            {isAdmin && (
              <label>Department<select name="departmentId" value={createForm.departmentId}
                onChange={updateCreateForm} required>
                <option value="">Select department</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select></label>
            )}
            <label>Team<select name="teamId" value={createForm.teamId} onChange={updateCreateForm} required>
              <option value="">Select {isAdmin ? "team" : "a team you manage"}</option>
              {createTeams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select></label>
            {isAdmin && (
              <label>Project manager<select name="managerId" value={createForm.managerId}
                onChange={updateCreateForm} required>
                <option value="">Select manager</option>
                {createForm.departmentId && createManagers.length === 0 &&
                  <option value="" disabled>No active manager in this department</option>}
                {createManagers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
              </select></label>
            )}
            <label>Priority<select name="priority" value={createForm.priority} onChange={updateCreateForm}>
              <option value="low">Low</option><option value="medium">Medium</option>
              <option value="high">High</option><option value="critical">Critical</option>
            </select></label>
            <label>Start date<input type="date" name="startDate" value={createForm.startDate} onChange={updateCreateForm} /></label>
            <label>Due date<input type="date" name="dueDate" value={createForm.dueDate} onChange={updateCreateForm} /></label>
          </div>
          {referenceError && <p className="field-hint" role="status">{referenceError}</p>}
          {formError && <p className="inline-alert" role="alert">{formError}</p>}
          {success && <p className="form-success" role="status">{success}</p>}
          <button className="primary-button" disabled={saving || Boolean(referenceError)}>
            {saving ? "Creating…" : "Create project"}
          </button>
        </form>
      )}

      <form className="filter-bar project-filter-bar" onSubmit={applyFilters}>
        <label className="filter-search">Search<input name="search" value={filterForm.search}
          onChange={updateFilterForm} placeholder="Project name" /></label>
        <label>Status<select name="status" value={filterForm.status} onChange={updateFilterForm}>
          <option value="">All statuses</option>
          {["planned", "active", "on_hold", "completed", "cancelled"].map((status) =>
            <option key={status} value={status}>{statusLabel(status)}</option>)}
        </select></label>
        <label>Priority<select name="priority" value={filterForm.priority} onChange={updateFilterForm}>
          <option value="">All priorities</option>
          {["low", "medium", "high", "critical"].map((priority) =>
            <option key={priority} value={priority}>{priority}</option>)}
        </select></label>
        <label>Department<select name="departmentId" value={filterForm.departmentId} onChange={updateFilterForm}>
          <option value="">All departments</option>
          {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select></label>
        <label>Team<select name="teamId" value={filterForm.teamId} onChange={updateFilterForm}>
          <option value="">All teams</option>
          {filterTeams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select></label>
        {isAdmin && (
          <>
            <label>Manager<select name="managerId" value={filterForm.managerId} onChange={updateFilterForm}>
              <option value="">All managers</option>
              {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
            </select></label>
            <label>Record<select name="isActive" value={filterForm.isActive} onChange={updateFilterForm}>
              <option value="">All projects</option><option value="active">Active</option>
              <option value="archived">Archived</option>
            </select></label>
          </>
        )}
        <button className="secondary-button">Apply filters</button>
      </form>

      {loading && <p className="state-message" role="status">Loading projects…</p>}
      {listError && <p className="inline-alert" role="alert">{listError}</p>}
      {!loading && !listError && projects.length === 0 &&
        <div className="empty-state">No projects found for these filters.</div>}
      {!loading && !listError && projects.length > 0 && (
        <>
          <div className="project-grid">
            {projects.map((project) => (
              <Link className="project-card" key={project.id} to={`/projects/${project.id}`}>
                <div className="project-card-heading">
                  <strong>{project.name}</strong>
                  <span className={`status-pill status-${project.status}`}>{statusLabel(project.status)}</span>
                </div>
                <p>{project.description || "No description provided."}</p>
                <div className="project-card-meta">
                  <span>{project.department?.name ?? "Department"} · {project.team?.name ?? "Team"}</span>
                  <span className={`priority-pill priority-${project.priority}`}>{project.priority} priority</span>
                </div>
                <small>Manager: {project.manager?.name ?? "Unassigned"}</small>
              </Link>
            ))}
          </div>
          <div className="pagination">
            <span>{pagination.total} projects</span>
            <div>
              <button className="secondary-button" disabled={filters.page <= 1 || loading}
                onClick={() => changePage(filters.page - 1)}>Previous</button>
              <span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
              <button className="secondary-button" disabled={filters.page >= pagination.totalPages || loading}
                onClick={() => changePage(filters.page + 1)}>Next</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ProjectDirectoryPage;
