import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { roleDashboardPath } from "./routeUtils.js";

const roleLabels = {
  admin: "Administrator",
  manager: "Team manager",
  employee: "Team member"
};

const AuthenticatedLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const navigation = [
    { to: roleDashboardPath(user.role), label: "Overview", icon: "▦", end: true },
    { to: "/users", label: "People", icon: "♙" },
    { to: "/departments", label: "Departments", icon: "▤" },
    { to: "/teams", label: "Teams", icon: "◉" },
    { to: "/projects", label: "Projects", icon: "▣" },
    { to: "/tasks", label: "Task board", icon: "☷" },
    ...(user.role === "employee" ? [{ to: "/tasks/my", label: "My tasks", icon: "✓" }] : []),
    { to: "/profile", label: "My profile", icon: "○" }
  ];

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
          {navigation.map((item) => (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              end={item.end}
              key={item.to}
              to={item.to}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
          {user.role === "admin" && (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              to="/admin/users/new"
            >
              <span aria-hidden="true">＋</span>
              Add teammate
            </NavLink>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help-mark" aria-hidden="true">?</div>
          <p>{user.role === "admin" ? "Admin controls" : "Team workspace"}</p>
          <span>
            {user.role === "admin"
              ? "Manage people, departments and teams."
              : "You can view information for your assigned teams."}
          </span>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-header">
          <div className="breadcrumb">Workspace <span>/</span> {roleLabels[user.role]}</div>
          <div className="header-account">
            <div className="avatar">{user.name?.slice(0, 1).toUpperCase() || "W"}</div>
            <div className="account-copy">
              <span>{user.name}</span>
              <small>{roleLabels[user.role]}</small>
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
        {logoutError && <p className="inline-alert layout-alert" role="alert">{logoutError}</p>}
        <Outlet />
      </section>
    </main>
  );
};

export default AuthenticatedLayout;
