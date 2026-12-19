import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const initialFilters = { page: 1, limit: 25, search: "", role: "", status: "", departmentId: "" };

const UserDirectoryPage = () => {
  const { user } = useAuth();
  const [filters, setFilters] = useState(initialFilters);
  const [form, setForm] = useState(initialFilters);
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [departmentLoadError, setDepartmentLoadError] = useState("");
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    organizationApi.users.list(filters)
      .then((result) => {
        if (active) {
          setUsers(result.users);
          setPagination(result.pagination);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [filters]);

  useEffect(() => {
    let active = true;
    organizationApi.departments.list({ page: 1, limit: 100 })
      .then((result) => {
        if (active) setDepartments(result.departments);
      })
      .catch((requestError) => {
        if (active) setDepartmentLoadError(requestError.message);
      });
    return () => { active = false; };
  }, []);

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };
  const applyFilters = (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    setFilters({ ...form, page: 1, limit: 25 });
  };
  const changePage = (page) => {
    setError("");
    setLoading(true);
    setFilters((current) => ({ ...current, page }));
  };

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEOPLE</p>
          <h1>User directory</h1>
          <p className="dashboard-description">
            {user.role === "admin"
              ? "Search and manage organization accounts."
              : "People in your active teams and your own profile."}
          </p>
        </div>
        {user.role === "admin" && (
          <Link className="primary-button" to="/admin/users/new">＋ Add user</Link>
        )}
      </div>

      <form className="filter-bar" onSubmit={applyFilters}>
        <label className="filter-search">
          Search
          <input name="search" value={form.search} onChange={updateForm}
            placeholder="Name or email" />
        </label>
        <label>
          Role
          <select name="role" value={form.role} onChange={updateForm}>
            <option value="">All roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
          </select>
        </label>
        <label>
          Status
          <select name="status" value={form.status} onChange={updateForm}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <label>
          Department
          <select name="departmentId" value={form.departmentId} onChange={updateForm}>
            <option value="">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </select>
        </label>
        <button className="secondary-button" type="submit">Apply filters</button>
      </form>
      {departmentLoadError && (
        <p className="field-hint" role="status">
          Department filters are unavailable: {departmentLoadError}
        </p>
      )}

      {loading && <p className="state-message" role="status">Loading people…</p>}
      {error && <p className="inline-alert" role="alert">{error}</p>}
      {!loading && !error && users.length === 0 && (
        <div className="empty-state">No users match these filters.</div>
      )}
      {!loading && !error && users.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th>Teams</th></tr>
              </thead>
              <tbody>
                {users.map((person) => (
                  <tr key={person.id}>
                    <td><Link className="table-primary-link" to={`/users/${person.id}`}>{person.name}</Link></td>
                    <td>{person.email}</td>
                    <td><span className="role-pill">{person.role}</span></td>
                    <td>{person.department?.name ?? "—"}</td>
                    <td><span className={`status-pill ${person.isActive ? "status-active" : "status-inactive"}`}>
                      {person.isActive ? "Active" : "Inactive"}
                    </span></td>
                    <td>{person.teams.map((team) => team.name).join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <span>{pagination.total} people</span>
            <div>
              <button className="secondary-button" type="button" disabled={filters.page <= 1 || loading}
                onClick={() => changePage(filters.page - 1)}>Previous</button>
              <span>Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
              <button className="secondary-button" type="button"
                disabled={filters.page >= pagination.totalPages || loading}
                onClick={() => changePage(filters.page + 1)}>Next</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default UserDirectoryPage;
