import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const TeamDirectoryPage = () => {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ page: 1, limit: 25, search: "", departmentId: "", status: "" });
  const [formFilters, setFormFilters] = useState({ search: "", departmentId: "", status: "" });
  const [teams, setTeams] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [createForm, setCreateForm] = useState({ name: "", description: "", departmentId: "", managerId: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [success, setSuccess] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    organizationApi.teams.list(filters)
      .then((result) => {
        if (active) {
          setTeams(result.teams);
          setPagination(result.pagination);
          setListError("");
        }
      })
      .catch((requestError) => { if (active) setListError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, reload]);

  useEffect(() => {
    let active = true;
    Promise.all([
      organizationApi.departments.list({ page: 1, limit: 100, status: "active" }),
      user.role === "admin"
        ? organizationApi.users.list({ page: 1, limit: 100, role: "manager", status: "active" })
        : Promise.resolve({ users: [] })
    ])
      .then(([departmentResult, managerResult]) => {
        if (!active) return;
        setDepartments(departmentResult.departments);
        setManagers(managerResult.users);
      })
      .catch((requestError) => { if (active) setReferenceError(requestError.message); });
    return () => { active = false; };
  }, [user.role]);

  const updateFilters = (event) => {
    setFormFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  };
  const applyFilters = (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    setFilters({ ...formFilters, page: 1, limit: 25 });
  };
  const updateCreateForm = (event) => {
    setCreateForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  };
  const create = async (event) => {
    event.preventDefault();
    if (createForm.name.trim().length < 2 || !createForm.departmentId || !createForm.managerId) {
      setError("Enter a team name and select an active department and manager.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.teams.create({
        ...createForm,
        name: createForm.name.trim(),
        description: createForm.description.trim(),
        memberIds: []
      });
      setCreateForm({ name: "", description: "", departmentId: "", managerId: "" });
      setSuccess("Team created.");
      setLoading(true);
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };
  const availableManagers = managers.filter(
    (manager) => manager.department?.id === createForm.departmentId
  );

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ORGANIZATION</p>
          <h1>Teams</h1>
          <p className="dashboard-description">
            {user.role === "admin" ? "Organize managers and employees around shared work." : "Teams assigned to your account."}
          </p>
        </div>
      </div>
      {user.role === "admin" && (
        <form className="panel-card inline-create-form" onSubmit={create}>
          <h2>Create a team</h2>
          <div className="form-grid">
            <label>Team name<input name="name" value={createForm.name} onChange={updateCreateForm}
              minLength={2} maxLength={100} required /></label>
            <label>Description<input name="description" value={createForm.description} onChange={updateCreateForm}
              maxLength={1000} /></label>
            <label>Department<select name="departmentId" value={createForm.departmentId}
              onChange={updateCreateForm} required>
              <option value="">Select department</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select></label>
            <label>Manager<select name="managerId" value={createForm.managerId}
              onChange={updateCreateForm} required>
              <option value="">Select manager</option>
              {createForm.departmentId && availableManagers.length === 0 && (
                <option value="" disabled>No active manager in this department</option>
              )}
              {availableManagers.map((manager) => <option key={manager.id} value={manager.id}>
                {manager.name} · {manager.department?.name ?? "No department"}
              </option>)}
            </select></label>
          </div>
          {referenceError && <p className="field-hint" role="status">{referenceError}</p>}
          {error && <p className="inline-alert" role="alert">{error}</p>}
          {success && <p className="form-success" role="status">{success}</p>}
          <button className="primary-button" disabled={saving || Boolean(referenceError)}>
            {saving ? "Creating…" : "Create team"}
          </button>
        </form>
      )}

      <form className="filter-bar" onSubmit={applyFilters}>
        <label className="filter-search">Search<input name="search" value={formFilters.search}
          onChange={updateFilters} placeholder="Team name" /></label>
        <label>Department<select name="departmentId" value={formFilters.departmentId} onChange={updateFilters}>
          <option value="">All departments</option>
          {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select></label>
        <label>Status<select name="status" value={formFilters.status} onChange={updateFilters}>
          <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Archived</option>
        </select></label>
        <button className="secondary-button">Apply filters</button>
      </form>
      {loading && <p className="state-message" role="status">Loading teams…</p>}
      {listError && <p className="inline-alert" role="alert">{listError}</p>}
      {!loading && !listError && teams.length === 0 && <div className="empty-state">No teams found.</div>}
      {!loading && !listError && teams.length > 0 && (
        <>
          <div className="resource-grid">
            {teams.map((team) => (
              <Link className="resource-card" key={team.id} to={`/teams/${team.id}`}>
                <span className="resource-card-icon" aria-hidden="true">◉</span>
                <span className="resource-card-copy">
                  <strong>{team.name}</strong>
                  <small>{team.department?.name ?? "Department not set"} · {team.members.length} members</small>
                  <small>Manager: {team.manager?.name ?? "Unassigned"}</small>
                </span>
                <span className="resource-card-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
          <div className="pagination">
            <span>{pagination.total} teams</span>
            <div>
              <button className="secondary-button" disabled={filters.page <= 1 || loading}
                onClick={() => {
                  setLoading(true);
                  setFilters((current) => ({ ...current, page: current.page - 1 }));
                }}>Previous</button>
              <span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
              <button className="secondary-button" disabled={filters.page >= pagination.totalPages || loading}
                onClick={() => {
                  setLoading(true);
                  setFilters((current) => ({ ...current, page: current.page + 1 }));
                }}>Next</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default TeamDirectoryPage;
