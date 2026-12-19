import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const DepartmentDirectory = () => {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ page: 1, limit: 25, search: "", status: "" });
  const [form, setForm] = useState({ search: "", status: "" });
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [success, setSuccess] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    organizationApi.departments.list(filters)
      .then((result) => {
        if (active) {
          setDepartments(result.departments);
          setPagination(result.pagination);
          setListError("");
        }
      })
      .catch((requestError) => {
        if (active) setListError(requestError.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, reload]);

  const applyFilters = (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    setFilters({ ...form, page: 1, limit: 25 });
  };

  const create = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Department name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.departments.create({ name: name.trim(), description: description.trim() });
      setName("");
      setDescription("");
      setSuccess("Department created.");
      setLoading(true);
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ORGANIZATION</p>
          <h1>Departments</h1>
          <p className="dashboard-description">
            {user.role === "admin" ? "Create and manage departments." : "Departments represented by your assigned teams."}
          </p>
        </div>
      </div>
      {user.role === "admin" && (
        <form className="panel-card inline-create-form" onSubmit={create}>
          <h2>Create a department</h2>
          <div className="form-grid">
            <label>Department name<input value={name} onChange={(event) => setName(event.target.value)}
              minLength={2} maxLength={100} required /></label>
            <label>Description<input value={description} onChange={(event) => setDescription(event.target.value)}
              maxLength={1000} /></label>
          </div>
          {error && <p className="inline-alert" role="alert">{error}</p>}
          {success && <p className="form-success" role="status">{success}</p>}
          <button className="primary-button" disabled={saving}>{saving ? "Creating…" : "Create department"}</button>
        </form>
      )}
      <form className="filter-bar" onSubmit={applyFilters}>
        <label className="filter-search">Search<input value={form.search}
          onChange={(event) => setForm((current) => ({ ...current, search: event.target.value }))}
          placeholder="Department name" /></label>
        <label>Status<select value={form.status}
          onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
          <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Archived</option>
        </select></label>
        <button className="secondary-button">Apply filters</button>
      </form>
      {loading && <p className="state-message" role="status">Loading departments…</p>}
      {listError && <p className="inline-alert" role="alert">{listError}</p>}
      {!loading && !listError && departments.length === 0 && <div className="empty-state">No departments found.</div>}
      {!loading && !listError && departments.length > 0 && (
        <>
          <div className="resource-grid">
            {departments.map((department) => (
              <Link className="resource-card" key={department.id} to={`/departments/${department.id}`}>
                <span className="resource-card-icon" aria-hidden="true">▤</span>
                <span className="resource-card-copy">
                  <strong>{department.name}</strong>
                  <small>{department.description || "No description"} · {department.isActive ? "Active" : "Archived"}</small>
                </span>
                <span className="resource-card-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
          <div className="pagination">
            <span>{pagination.total} departments</span>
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

const DepartmentDetails = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const [department, setDepartment] = useState(null);
  const [loadedId, setLoadedId] = useState(null);
  const [form, setForm] = useState({ name: "", description: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    const result = await organizationApi.departments.get(id);
    setDepartment(result.department);
    setLoadedId(id);
    setForm({ name: result.department.name, description: result.department.description ?? "" });
  };

  useEffect(() => {
    let active = true;
    organizationApi.departments.get(id)
      .then(({ department: result }) => {
        if (active) {
          setDepartment(result);
          setLoadedId(id);
          setError("");
          setForm({ name: result.name, description: result.description ?? "" });
        }
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const save = async (event) => {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      setError("Department name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await organizationApi.departments.update(id, {
        name: form.name.trim(),
        description: form.description.trim()
      });
      await load();
      setSuccess("Department updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async () => {
    const action = department.isActive ? "archive" : "reactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${department.name}?`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      if (department.isActive) await organizationApi.departments.archive(id);
      else await organizationApi.departments.update(id, { isActive: true });
      await load();
      setSuccess(`Department ${department.isActive ? "archived" : "reactivated"}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && loadedId !== id) return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  if (loading || loadedId !== id) return <div className="dashboard-content"><p className="state-message" role="status">Loading department…</p></div>;
  if (!department) return null;
  return (
    <div className="dashboard-content">
      <Link className="back-link" to="/departments">← Back to departments</Link>
      <div className="page-heading">
        <div><p className="eyebrow">DEPARTMENT DETAILS</p><h1>{department.name}</h1></div>
        <span className={`status-pill ${department.isActive ? "status-active" : "status-inactive"}`}>
          {department.isActive ? "Active" : "Archived"}
        </span>
      </div>
      <section className="panel-card detail-panel">
        {user.role === "admin" ? (
          <form className="stacked-form" onSubmit={save}>
            <label htmlFor="department-name">Name</label>
            <input id="department-name" value={form.name} minLength={2} maxLength={100}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required />
            <label htmlFor="department-description">Description</label>
            <textarea id="department-description" value={form.description} maxLength={1000}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
            {error && <p className="inline-alert" role="alert">{error}</p>}
            {success && <p className="form-success" role="status">{success}</p>}
            <div className="button-row">
              <button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
              <button className="danger-button" type="button" disabled={saving} onClick={toggleArchive}>
                {department.isActive ? "Archive department" : "Reactivate department"}
              </button>
            </div>
          </form>
        ) : <p>{department.description || "No description provided."}</p>}
      </section>
    </div>
  );
};

const DepartmentPage = () => {
  const { id } = useParams();
  return id ? <DepartmentDetails /> : <DepartmentDirectory />;
};

export default DepartmentPage;
