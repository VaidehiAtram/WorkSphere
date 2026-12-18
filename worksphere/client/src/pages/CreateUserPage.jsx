import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../auth/authApi.js";
import { createUserSchema } from "../auth/authSchema.js";
import { organizationApi } from "../auth/organizationApi.js";

const initialValues = {
  name: "",
  email: "",
  password: "",
  role: "employee",
  departmentId: ""
};

const CreateUserPage = () => {
  const [values, setValues] = useState(initialValues);
  const [departments, setDepartments] = useState([]);
  const [departmentError, setDepartmentError] = useState("");
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    organizationApi.departments.list({ page: 1, limit: 100, status: "active" })
      .then(({ departments: results }) => {
        if (active) setDepartments(results);
      })
      .catch((error) => {
        if (active) setDepartmentError(error.message);
      });
    return () => { active = false; };
  }, []);

  const update = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: "" }));
    setRequestError("");
    setSuccess("");
  };

  const submit = async (event) => {
    event.preventDefault();
    const input = { ...values };
    if (!input.departmentId) delete input.departmentId;
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(Object.fromEntries(
        parsed.error.issues.map((issue) => [issue.path[0], issue.message])
      ));
      return;
    }

    setSubmitting(true);
    setRequestError("");
    setSuccess("");
    try {
      await authApi.createUser(parsed.data);
      setValues(initialValues);
      setSuccess("Account created. Share the temporary password securely with your teammate.");
    } catch (error) {
      setRequestError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dashboard-content">
      <Link className="back-link" to="/users">← Back to people</Link>
      <p className="eyebrow">ADMINISTRATION</p>
      <h1 className="create-user-title">Add a teammate</h1>
      <p className="dashboard-description">
        Create an account and choose the role and department that fit their work.
      </p>

      <form className="create-user-card" onSubmit={submit} noValidate>
        <div className="form-card-heading">
          <span className="shortcut-icon" aria-hidden="true">＋</span>
          <div><h2>Account details</h2><p>All fields are required except department.</p></div>
        </div>
        <label htmlFor="user-name">Full name</label>
        <input id="user-name" name="name" value={values.name} onChange={update}
          autoComplete="name" aria-invalid={Boolean(errors.name)} required />
        {errors.name && <span className="field-error">{errors.name}</span>}

        <label htmlFor="user-email">Work email</label>
        <input id="user-email" name="email" type="email" value={values.email}
          onChange={update} autoComplete="email" aria-invalid={Boolean(errors.email)} required />
        {errors.email && <span className="field-error">{errors.email}</span>}

        <label htmlFor="user-password">Temporary password</label>
        <input id="user-password" name="password" type="password" value={values.password}
          onChange={update} autoComplete="new-password" aria-describedby="password-hint"
          aria-invalid={Boolean(errors.password)} required />
        <small id="password-hint" className="field-hint">
          At least 12 characters. Share it through a secure channel.
        </small>
        {errors.password && <span className="field-error">{errors.password}</span>}

        <label htmlFor="user-role">Workspace role</label>
        <select id="user-role" name="role" value={values.role} onChange={update}>
          <option value="employee">Employee</option>
          <option value="manager">Manager</option>
          <option value="admin">Admin</option>
        </select>

        <label htmlFor="user-department">Department</label>
        <select id="user-department" name="departmentId" value={values.departmentId}
          onChange={update}>
          <option value="">No department yet</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>{department.name}</option>
          ))}
        </select>
        {departmentError && <p className="field-hint" role="status">
          Departments could not be loaded: {departmentError}
        </p>}

        {requestError && <div className="form-alert" role="alert">{requestError}</div>}
        {success && <div className="form-success" role="status">{success}</div>}
        <div className="create-user-actions">
          <Link className="secondary-button button-link" to="/users">Cancel</Link>
          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? "Creating account…" : "Create account"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateUserPage;
