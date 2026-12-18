import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { authApi } from "../auth/authApi.js";
import { createUserSchema } from "../auth/authSchema.js";

const CreateUserPage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    role: "employee"
  });
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: "" }));
    setRequestError("");
    setSuccess("");
  };

  const submit = async (event) => {
    event.preventDefault();
    const parsed = createUserSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path[0], issue.message])
        )
      );
      return;
    }

    setSubmitting(true);
    setRequestError("");
    setSuccess("");
    try {
      await authApi.createUser(parsed.data);
      setValues({ name: "", email: "", password: "", role: "employee" });
      setSuccess("Account created. Share the temporary password securely with your teammate.");
    } catch (error) {
      setRequestError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setRequestError(error.message);
    }
  };

  return (
    <main className="workspace-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" to="/admin/dashboard">
          <span className="brand-symbol" aria-hidden="true">W</span>
          <span>worksphere</span>
        </Link>
        <p className="nav-section-label">WORKSPACE</p>
        <nav aria-label="Workspace navigation">
          <Link className="nav-link" to="/admin/dashboard"><span aria-hidden="true">▦</span> Overview</Link>
          <Link className="nav-link active" to="/admin/users/new"><span aria-hidden="true">＋</span> Add a teammate</Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help-mark" aria-hidden="true">?</div>
          <p>Admin controls</p>
          <span>Accounts are provisioned by administrators only.</span>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-header">
          <div className="breadcrumb">Workspace <span>/</span> People <span>/</span> Add teammate</div>
          <div className="header-account">
            <div className="avatar">{user.name?.slice(0, 1).toUpperCase() || "A"}</div>
            <div className="account-copy"><span>{user.name}</span><small>Administrator</small></div>
            <button className="logout-button" type="button" onClick={handleLogout}>Sign out</button>
          </div>
        </header>

        <div className="dashboard-content">
          <button
            className="back-link"
            type="button"
            onClick={() => navigate("/admin/dashboard")}
          >
            ← Back to overview
          </button>
          <p className="eyebrow">ADMINISTRATION</p>
          <h1 className="create-user-title">Add a teammate</h1>
          <p className="dashboard-description">
            Create an account and choose the role that fits their work.
          </p>

          <form className="create-user-card" onSubmit={submit} noValidate>
            <div className="form-card-heading">
              <span className="shortcut-icon" aria-hidden="true">＋</span>
              <div><h2>Account details</h2><p>All fields are required.</p></div>
            </div>
            <label htmlFor="user-name">Full name</label>
            <input
              id="user-name"
              name="name"
              value={values.name}
              onChange={update}
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              required
            />
            {errors.name && <span className="field-error">{errors.name}</span>}

            <label htmlFor="user-email">Work email</label>
            <input
              id="user-email"
              name="email"
              type="email"
              value={values.email}
              onChange={update}
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              required
            />
            {errors.email && <span className="field-error">{errors.email}</span>}

            <label htmlFor="user-password">Temporary password</label>
            <input
              id="user-password"
              name="password"
              type="password"
              value={values.password}
              onChange={update}
              autoComplete="new-password"
              aria-describedby="password-hint"
              aria-invalid={Boolean(errors.password)}
              required
            />
            <small id="password-hint" className="field-hint">At least 12 characters. Share it through a secure channel.</small>
            {errors.password && <span className="field-error">{errors.password}</span>}

            <label htmlFor="user-role">Workspace role</label>
            <select id="user-role" name="role" value={values.role} onChange={update}>
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>

            {requestError && <div className="form-alert" role="alert">{requestError}</div>}
            {success && <div className="form-success" role="status">{success}</div>}

            <div className="create-user-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => navigate("/admin/dashboard")}
              >
                Cancel
              </button>
              <button className="primary-button" type="submit" disabled={submitting}>
                {submitting ? "Creating account…" : "Create account"}
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
};

export default CreateUserPage;
