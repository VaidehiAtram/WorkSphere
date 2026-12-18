import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const DashboardPage = () => {
  const { user } = useAuth();
  const [teams, setTeams] = useState([]);
  const [totalTeams, setTotalTeams] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    organizationApi.teams.list({ page: 1, limit: 6, status: "active" })
      .then((result) => {
        if (active) {
          setTeams(result.teams);
          setTotalTeams(result.pagination.total);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const isAdmin = user.role === "admin";

  return (
    <div className="dashboard-content">
      <div className="welcome-line">
        <div>
          <p className="eyebrow">{user.role.toUpperCase()} WORKSPACE</p>
          <h1>
            {isAdmin
              ? "Organization overview"
              : user.role === "manager" ? "Your team, in focus" : "Your work, in sync"}
          </h1>
          <p className="dashboard-description">
            {isAdmin
              ? "Manage the people, departments and teams in your organization."
              : "See the active teams you are assigned to and the people you work with."}
          </p>
        </div>
        {!loading && !error && (
          <div className="today-chip">
            <span className="metric-dot" />
            {totalTeams} active {totalTeams === 1 ? "team" : "teams"} visible
          </div>
        )}
      </div>

      <section className="welcome-card dashboard-welcome-card">
        <div className="welcome-card-copy">
          <span className="welcome-icon" aria-hidden="true">◉</span>
          <p className="eyebrow">WELCOME, {user.name.toUpperCase()}</p>
          <h2>Your organization workspace</h2>
          <p>
            Use the workspace navigation to view people, departments and team
            assignments available to your account.
          </p>
          {isAdmin && (
            <Link className="primary-button dashboard-action" to="/admin/users/new">
              Add a teammate <span aria-hidden="true">→</span>
            </Link>
          )}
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

      <section className="resource-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ORGANIZATION</p>
            <h2>Active teams</h2>
          </div>
          <Link className="text-link" to="/teams">View all teams →</Link>
        </div>
        {loading && <p className="state-message" role="status">Loading teams…</p>}
        {error && <p className="inline-alert" role="alert">{error}</p>}
        {!loading && !error && teams.length === 0 && (
          <div className="empty-state">No active teams are available to your account.</div>
        )}
        {!loading && !error && teams.length > 0 && (
          <div className="resource-grid">
            {teams.map((team) => (
              <Link className="resource-card" key={team.id} to={`/teams/${team.id}`}>
                <span className="resource-card-icon" aria-hidden="true">◉</span>
                <span className="resource-card-copy">
                  <strong>{team.name}</strong>
                  <small>{team.department?.name ?? "Department not set"}</small>
                </span>
                <span className="resource-card-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default DashboardPage;
