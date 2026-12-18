import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { roleDashboardPath } from "../components/routeUtils.js";

const roleDetails = {
  admin: {
    title: "Organization overview",
    description: "A clear view of your people, teams, and active work.",
    label: "Administrator",
    initial: "A"
  },
  manager: {
    title: "Your team, in focus",
    description: "Keep projects moving and give your team a shared sense of progress.",
    label: "Team manager",
    initial: "M"
  },
  employee: {
    title: "Your work, in sync",
    description: "Pick up where you left off and keep your next steps moving.",
    label: "Team member",
    initial: "E"
  }
};

const DashboardPage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const details = roleDetails[user.role];

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <main className="workspace-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" to={roleDashboardPath(user.role)}>
          <span className="brand-symbol" aria-hidden="true">W</span>
          <span>worksphere</span>
        </Link>
        <p className="nav-section-label">WORKSPACE</p>
        <nav aria-label="Workspace navigation">
          <Link className="nav-link active" to={roleDashboardPath(user.role)}>
            <span aria-hidden="true">▦</span> Overview
          </Link>
          {user.role === "admin" && (
            <Link className="nav-link" to="/admin/users/new">
              <span aria-hidden="true">＋</span> Add a teammate
            </Link>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help-mark" aria-hidden="true">?</div>
          <p>Need a hand?</p>
          <span>Your administrator can help with account access.</span>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-header">
          <div className="breadcrumb">Workspace <span>/</span> Overview</div>
          <div className="header-account">
            <div className="avatar">{user.name?.slice(0, 1).toUpperCase() || details.initial}</div>
            <div className="account-copy">
              <span>{user.name}</span>
              <small>{details.label}</small>
            </div>
            <button
              className="logout-button"
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="welcome-line">
            <div>
              <p className="eyebrow">{details.label.toUpperCase()} WORKSPACE</p>
              <h1>{details.title}</h1>
              <p className="dashboard-description">{details.description}</p>
            </div>
            <div className="today-chip">
              <span className="metric-dot" /> Workspace connected
            </div>
          </div>

          {logoutError && <p className="inline-alert" role="alert">{logoutError}</p>}

          <section className="welcome-card">
            <div className="welcome-card-copy">
              <span className="welcome-icon" aria-hidden="true">✦</span>
              <p className="eyebrow">YOU’RE ALL SET</p>
              <h2>Welcome to your WorkSphere.</h2>
              <p>
                Your secure sign-in is ready. This workspace will bring your
                projects and team activity together as those features come online.
              </p>
            </div>
            <div className="welcome-illustration" aria-hidden="true">
              <div className="orbit orbit-one" />
              <div className="orbit orbit-two" />
              <div className="orbit-center">W</div>
              <span className="orbit-node node-one">✓</span>
              <span className="orbit-node node-two">↗</span>
              <span className="orbit-node node-three">✦</span>
            </div>
          </section>

          {user.role === "admin" && (
            <section className="admin-shortcut">
              <div>
                <span className="shortcut-icon" aria-hidden="true">＋</span>
                <div>
                  <h2>Build your team</h2>
                  <p>Create a secure account for a new teammate.</p>
                </div>
              </div>
              <button
                className="secondary-button"
                type="button"
                onClick={() => navigate("/admin/users/new")}
              >
                Add teammate <span aria-hidden="true">→</span>
              </button>
            </section>
          )}

          <p className="dashboard-footnote">
            Signed in securely as <strong>{user.email}</strong>
          </p>
        </div>
      </section>
    </main>
  );
};

export default DashboardPage;
