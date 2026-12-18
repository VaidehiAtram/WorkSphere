import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { loginSchema } from "../auth/authSchema.js";
import { roleDashboardPath } from "../components/routeUtils.js";

const BrandMark = () => (
  <div className="brand-lockup">
    <span className="brand-symbol" aria-hidden="true">
      W
    </span>
    <span>worksphere</span>
  </div>
);

const LoginPage = () => {
  const { user, status, sessionError, refreshUser, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (status === "loading") {
    return (
      <main className="screen-state" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <p>Restoring your secure session…</p>
      </main>
    );
  }

  if (status === "error") {
    return (
      <main className="screen-state">
        <p role="alert">{sessionError}</p>
        <button className="secondary-button" type="button" onClick={refreshUser}>
          Try again
        </button>
      </main>
    );
  }

  if (user) {
    return <Navigate to={roleDashboardPath(user.role)} replace />;
  }

  const updateValue = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: "" }));
    setRequestError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setRequestError("");
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [issue.path[0], issue.message])
        )
      );
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const currentUser = await login({
        email: parsed.data.email,
        password: parsed.data.password
      });
      const intendedPath = location.state?.from?.pathname;
      navigate(
        intendedPath?.startsWith("/") ? intendedPath : roleDashboardPath(currentUser.role),
        { replace: true }
      );
    } catch (error) {
      setRequestError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-shell">
      <section className="login-story" aria-label="WorkSphere overview">
        <div className="story-grid" aria-hidden="true" />
        <div className="story-content">
          <BrandMark />
          <div className="story-copy">
            <p className="eyebrow">One workspace. Shared momentum.</p>
            <h1>Make great work happen, together.</h1>
            <p className="story-description">
              Bring your people, projects, and progress into one clear view.
            </p>
          </div>
          <div className="story-metrics" aria-label="WorkSphere platform highlights">
            <div>
              <span className="metric-dot" />
              <span>Built for focused teams</span>
            </div>
            <span className="story-version">WorkSphere · Team workspace</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="mobile-brand">
            <BrandMark />
          </div>
          <p className="eyebrow login-eyebrow">WELCOME BACK</p>
          <h2>Sign in to your workspace</h2>
          <p className="login-subtitle">
            Use the account provided by your WorkSphere administrator.
          </p>

          <form className="login-form" onSubmit={submit} noValidate>
            <label htmlFor="email">Work email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@company.com"
              value={values.email}
              onChange={updateValue}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "email-error" : undefined}
              required
            />
            {errors.email && (
              <span className="field-error" id="email-error">
                {errors.email}
              </span>
            )}

            <div className="password-label-row">
              <label htmlFor="password">Password</label>
              <span className="secure-label">
                <span aria-hidden="true">⌑</span> Secure sign-in
              </span>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={values.password}
              onChange={updateValue}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "password-error" : undefined}
              required
            />
            {errors.password && (
              <span className="field-error" id="password-error">
                {errors.password}
              </span>
            )}

            {requestError && (
              <div className="form-alert" role="alert">
                <span aria-hidden="true">!</span>
                {requestError}
              </div>
            )}

            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="button-spinner" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in <span aria-hidden="true">→</span>
                </>
              )}
            </button>
          </form>

          <p className="provisioning-note">
            Need access? Contact your workspace administrator.
          </p>
          <p className="login-footer">© 2026 WorkSphere. Your work, in sync.</p>
        </div>
      </section>
    </main>
  );
};

export default LoginPage;
