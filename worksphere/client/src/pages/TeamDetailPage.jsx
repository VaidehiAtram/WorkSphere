import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const TeamDetailPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [team, setTeam] = useState(null);
  const [loadedId, setLoadedId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [managers, setManagers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState({ name: "", description: "", departmentId: "" });
  const [managerId, setManagerId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const [success, setSuccess] = useState("");
  const isAdmin = user.role === "admin";

  const loadTeam = async () => {
    const { team: result } = await organizationApi.teams.get(id);
    setTeam(result);
    setLoadedId(id);
    setForm({
      name: result.name,
      description: result.description ?? "",
      departmentId: result.department?.id ?? ""
    });
    setManagerId(result.manager?.id ?? "");
  };

  useEffect(() => {
    let active = true;
    organizationApi.teams.get(id)
      .then(({ team: result }) => {
        if (!active) return;
        setTeam(result);
        setLoadedId(id);
        setError("");
        setForm({
          name: result.name,
          description: result.description ?? "",
          departmentId: result.department?.id ?? ""
        });
        setManagerId(result.manager?.id ?? "");
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([
      organizationApi.departments.list({ page: 1, limit: 100, status: "active" }),
      organizationApi.users.list({
        page: 1,
        limit: 100,
        departmentId: form.departmentId || undefined,
        role: "manager",
        status: "active"
      }),
      organizationApi.users.list({
        page: 1,
        limit: 100,
        departmentId: team?.department?.id,
        role: "employee",
        status: "active"
      })
    ])
      .then(([departmentResult, managerResult, employeeResult]) => {
        if (!active) return;
        setDepartments(departmentResult.departments);
        setManagers(managerResult.users);
        setEmployees(employeeResult.users);
      })
      .catch((requestError) => { if (active) setReferenceError(requestError.message); });
    return () => { active = false; };
  }, [isAdmin, form.departmentId, team?.department?.id]);

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
    setSuccess("");
  };

  const save = async (event) => {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      setError("Team name must be at least 2 characters.");
      return;
    }
    const changes = {};
    if (form.name.trim() !== team.name) changes.name = form.name.trim();
    if (form.description.trim() !== (team.description ?? "")) changes.description = form.description.trim();
    if (form.departmentId !== (team.department?.id ?? "")) changes.departmentId = form.departmentId;
    if (!Object.keys(changes).length) {
      setSuccess("No team changes to save.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.teams.update(id, changes);
      await loadTeam();
      setSuccess("Team updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const changeManager = async (event) => {
    event.preventDefault();
    const nextManagerId = managerId || null;
    if (nextManagerId === (team.manager?.id ?? null)) {
      setSuccess("The current manager is unchanged.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.teams.setManager(id, nextManagerId);
      await loadTeam();
      setSuccess("Team manager updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const addMember = async (event) => {
    event.preventDefault();
    if (!memberId) {
      setError("Select an employee to add.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.teams.addMember(id, memberId);
      setMemberId("");
      await loadTeam();
      setSuccess("Team member added.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${member.name} from ${team.name}?`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.teams.removeMember(id, member.id);
      await loadTeam();
      setSuccess(`${member.name} removed from the team.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const archive = async () => {
    if (!window.confirm(`Archive ${team.name}? Team records and memberships will be retained.`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.teams.archive(id);
      await loadTeam();
      setSuccess("Team archived.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && loadedId !== id) return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  if (loading || loadedId !== id) return <div className="dashboard-content"><p className="state-message" role="status">Loading team…</p></div>;
  if (!team) return null;

  const memberIds = new Set(team.members.map((member) => member.id));
  const availableEmployees = employees.filter((employee) => !memberIds.has(employee.id));
  return (
    <div className="dashboard-content">
      <Link className="back-link" to="/teams">← Back to teams</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">TEAM DETAILS</p>
          <h1>{team.name}</h1>
          <p className="dashboard-description">{team.department?.name ?? "Department not set"}</p>
        </div>
        <span className={`status-pill ${team.isActive ? "status-active" : "status-inactive"}`}>
          {team.isActive ? "Active" : "Archived"}
        </span>
      </div>
      {error && <p className="inline-alert" role="alert">{error}</p>}
      {success && <p className="form-success" role="status">{success}</p>}
      {referenceError && isAdmin && <p className="field-hint" role="status">{referenceError}</p>}

      <div className="detail-grid">
        <section className="panel-card">
          <div className="section-heading"><div><p className="eyebrow">TEAM</p><h2>Details</h2></div></div>
          {isAdmin && team.isActive ? (
            <form className="stacked-form" onSubmit={save}>
              <label htmlFor="team-name">Name</label>
              <input id="team-name" name="name" value={form.name} onChange={updateForm}
                minLength={2} maxLength={100} required />
              <label htmlFor="team-description">Description</label>
              <textarea id="team-description" name="description" value={form.description}
                onChange={updateForm} maxLength={1000} />
              <label htmlFor="team-department">Department</label>
              <select id="team-department" name="departmentId" value={form.departmentId}
                onChange={updateForm} required>
                {departments.map((department) => <option key={department.id} value={department.id}>
                  {department.name}
                </option>)}
              </select>
              <div className="button-row">
                <button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
                <button className="danger-button" type="button" onClick={archive} disabled={saving}>
                  Archive team
                </button>
              </div>
            </form>
          ) : (
            <p className="detail-muted">{team.description || "No description provided."}</p>
          )}
        </section>

        <section className="panel-card">
          <div className="section-heading"><div><p className="eyebrow">LEADERSHIP</p><h2>Team manager</h2></div></div>
          {team.manager ? (
            <Link className="person-summary" to={`/users/${team.manager.id}`}>
              <span className="avatar">{team.manager.name.slice(0, 1).toUpperCase()}</span>
              <span><strong>{team.manager.name}</strong><small>{team.manager.email}</small></span>
            </Link>
          ) : <p className="empty-state compact-empty">No manager assigned.</p>}
          {isAdmin && team.isActive && (
            <form className="inline-assignment-form" onSubmit={changeManager}>
              <label htmlFor="team-manager">Change manager</label>
              <select id="team-manager" value={managerId} onChange={(event) => setManagerId(event.target.value)}>
                <option value="">Unassigned</option>
                {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}
              </select>
              <button className="secondary-button" disabled={saving}>Assign manager</button>
            </form>
          )}
          {isAdmin && team.isActive && (
            <p className="field-hint">Unassign the manager to resolve a department transfer; assign a manager in the new department afterward.</p>
          )}
        </section>
      </div>

      <section className="panel-card members-panel">
        <div className="section-heading">
          <div><p className="eyebrow">MEMBERSHIP</p><h2>Team members ({team.members.length})</h2></div>
        </div>
        {isAdmin && team.isActive && (
          <form className="inline-assignment-form member-add-form" onSubmit={addMember}>
            <label htmlFor="team-member">Add employee</label>
            <select id="team-member" value={memberId} onChange={(event) => setMemberId(event.target.value)}>
              <option value="">Select employee</option>
              {availableEmployees.map((employee) => <option key={employee.id} value={employee.id}>
                {employee.name} · {employee.email}
              </option>)}
            </select>
            <button className="secondary-button" disabled={saving || !availableEmployees.length}>Add member</button>
          </form>
        )}
        {team.members.length === 0 ? <div className="empty-state compact-empty">No members assigned.</div> : (
          <ul className="member-directory">
            {team.members.map((member) => (
              <li key={member.id}>
                <Link className="person-summary" to={`/users/${member.id}`}>
                  <span className="avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                  <span><strong>{member.name}</strong><small>{member.email}</small></span>
                </Link>
                {isAdmin && team.isActive && (
                  <button className="text-danger" type="button" disabled={saving}
                    onClick={() => removeMember(member)}>Remove</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default TeamDetailPage;
