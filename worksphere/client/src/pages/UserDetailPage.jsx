import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const UserDetailPage = () => {
  const { id } = useParams();
  const { user: currentUser } = useAuth();
  const [person, setPerson] = useState(null);
  const [loadedId, setLoadedId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const isAdmin = currentUser.role === "admin";
  const isSelf = currentUser.id === id;

  const load = async () => {
    const result = await organizationApi.users.get(id);
    setPerson(result.user);
    setLoadedId(id);
    setForm({
      name: result.user.name,
      email: result.user.email,
      role: result.user.role,
      departmentId: result.user.department?.id ?? ""
    });
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      organizationApi.users.get(id),
      isAdmin
        ? organizationApi.departments.list({ page: 1, limit: 100, status: "active" })
        : Promise.resolve({ departments: [] })
    ])
      .then(([userResult, departmentResult]) => {
        if (!active) return;
        setPerson(userResult.user);
        setLoadedId(id);
        setError("");
        setDepartments(departmentResult.departments);
        setForm({
          name: userResult.user.name,
          email: userResult.user.email,
          role: userResult.user.role,
          departmentId: userResult.user.department?.id ?? ""
        });
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id, isAdmin]);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
    setSuccess("");
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || form.name.trim().length < 2 || !form.email.includes("@")) {
      setError("Enter a valid name and work email.");
      return;
    }

    const changes = {};
    if (form.name.trim() !== person.name) changes.name = form.name.trim();
    if (form.email.trim().toLowerCase() !== person.email) {
      changes.email = form.email.trim().toLowerCase();
    }
    if (isAdmin && form.role !== person.role) changes.role = form.role;
    const previousDepartment = person.department?.id ?? "";
    if (isAdmin && form.departmentId !== previousDepartment) {
      changes.departmentId = form.departmentId || null;
    }
    if (!Object.keys(changes).length) {
      setSuccess("No profile changes to save.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      if (isAdmin) {
        await organizationApi.users.update(id, changes);
      } else {
        await organizationApi.users.updateSelf(changes);
      }
      await load();
      setSuccess("Profile updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async () => {
    const action = person.isActive ? "deactivate" : "reactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${person.name}'s account?`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.users.setStatus(id, !person.isActive);
      await load();
      setSuccess(`Account ${person.isActive ? "deactivated" : "reactivated"}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && loadedId !== id) return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  if (loading || loadedId !== id) return <div className="dashboard-content"><p className="state-message" role="status">Loading user…</p></div>;
  if (!person || !form) return null;

  const canEdit = isAdmin || isSelf;
  return (
    <div className="dashboard-content">
      <Link className="back-link" to="/users">← Back to people</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEOPLE / USER DETAILS</p>
          <h1>{person.name}</h1>
          <p className="dashboard-description">{person.email}</p>
        </div>
        <span className={`status-pill ${person.isActive ? "status-active" : "status-inactive"}`}>
          {person.isActive ? "Active account" : "Inactive account"}
        </span>
      </div>

      <div className="detail-grid">
        <section className="panel-card">
          <div className="section-heading">
            <div><p className="eyebrow">PROFILE</p><h2>Account details</h2></div>
          </div>
          {canEdit ? (
            <form className="stacked-form" onSubmit={save} noValidate>
              <label htmlFor="detail-name">Full name</label>
              <input id="detail-name" name="name" value={form.name} onChange={update} required minLength={2} />
              <label htmlFor="detail-email">Work email</label>
              <input id="detail-email" name="email" type="email" value={form.email} onChange={update} required />
              {isAdmin && (
                <>
                  <label htmlFor="detail-role">Role</label>
                  <select id="detail-role" name="role" value={form.role} onChange={update}>
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="employee">Employee</option>
                  </select>
                  <label htmlFor="detail-department">Department</label>
                  <select id="detail-department" name="departmentId" value={form.departmentId} onChange={update}>
                    <option value="">No department</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>{department.name}</option>
                    ))}
                    {person.department && !departments.some((department) => department.id === person.department.id) && (
                      <option value={person.department.id}>{person.department.name} (archived)</option>
                    )}
                  </select>
                </>
              )}
              {error && <p className="inline-alert" role="alert">{error}</p>}
              {success && <p className="form-success" role="status">{success}</p>}
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </form>
          ) : (
            <dl className="detail-list">
              <div><dt>Role</dt><dd>{person.role}</dd></div>
              <div><dt>Department</dt><dd>{person.department?.name ?? "Not assigned"}</dd></div>
              <div><dt>Teams</dt><dd>{person.teams.map((team) => team.name).join(", ") || "None"}</dd></div>
            </dl>
          )}
        </section>

        <section className="panel-card">
          <div className="section-heading">
            <div><p className="eyebrow">ORGANIZATION</p><h2>Memberships</h2></div>
          </div>
          <p className="detail-muted">
            {person.department?.name ?? "No department assigned"}
          </p>
          {person.teams.length ? (
            <ul className="membership-list">
              {person.teams.map((team) => (
                <li key={team.id}>
                  <Link to={`/teams/${team.id}`}>{team.name}</Link>
                  <span>{team.role === "manager" ? "Manager" : "Member"}</span>
                </li>
              ))}
            </ul>
          ) : <p className="empty-state compact-empty">No team memberships.</p>}
          {isAdmin && !isSelf && (
            <button className="danger-button" type="button" disabled={saving} onClick={toggleStatus}>
              {person.isActive ? "Deactivate account" : "Reactivate account"}
            </button>
          )}
        </section>
      </div>
    </div>
  );
};

export default UserDetailPage;
