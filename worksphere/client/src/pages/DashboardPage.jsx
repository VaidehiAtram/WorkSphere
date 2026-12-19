import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import { organizationApi } from "../auth/organizationApi.js";

const statusNames = {
  todo: "To do",
  in_progress: "In progress",
  in_review: "In review",
  blocked: "Blocked",
  done: "Completed",
  cancelled: "Cancelled"
};
const dateLabel = (value) => value
  ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value))
  : "No due date";
const statusClass = (status) => status.replaceAll("_", "-");

const MetricCard = ({ label, value, hint }) => (
  <article className="dashboard-metric">
    <span>{label}</span>
    <strong>{value}</strong>
    {hint && <small>{hint}</small>}
  </article>
);

const TaskRows = ({ title, tasks, emptyText, showAssignee = false }) => (
  <section className="panel-card dashboard-panel">
    <div className="section-heading">
      <div><p className="eyebrow">TASKS</p><h2>{title}</h2></div>
      <Link className="text-link" to="/tasks">View task board →</Link>
    </div>
    {tasks.length === 0 ? <p className="empty-state">{emptyText}</p> : (
      <ul className="dashboard-task-list">
        {tasks.map((task) => (
          <li key={task.id}>
            <Link to={`/tasks/${task.id}`} className="dashboard-task-title">{task.title}</Link>
            <span className="dashboard-task-project">{task.project?.name ?? "Project"}</span>
            {showAssignee && <span className="dashboard-task-project">{task.assignee?.name ?? "Unassigned"}</span>}
            <span className={`status-pill status-${statusClass(task.status)}`}>{statusNames[task.status] ?? task.status}</span>
            <time dateTime={task.dueDate ?? undefined}>{dateLabel(task.dueDate)}</time>
          </li>
        ))}
      </ul>
    )}
  </section>
);

const DashboardPage = () => {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    organizationApi.dashboard.get()
      .then(({ dashboard: result }) => {
        if (active) setDashboard(result);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading) {
    return <div className="dashboard-content"><p className="state-message" role="status">Loading your dashboard…</p></div>;
  }
  if (error) {
    return <div className="dashboard-content"><p className="inline-alert" role="alert">{error}</p></div>;
  }
  if (!dashboard) return null;

  const isAdmin = user.role === "admin";
  const isManager = user.role === "manager";
  const metrics = dashboard.metrics;
  const title = isAdmin ? "Organization overview" : isManager ? "Your team, in focus" : "Your work, in sync";
  const description = isAdmin
    ? "Live activity across your organization."
    : isManager
      ? "Project delivery and team workload across your active projects."
      : "Your assigned work, deadlines and progress.";
  const cards = isAdmin
    ? [
        ["Active users", metrics.activeUsers],
        ["Departments", metrics.activeDepartments],
        ["Teams", metrics.activeTeams],
        ["Active projects", metrics.activeProjects],
        ["Active tasks", metrics.activeTasks],
        ["Task completion", `${metrics.completionPercent}%`],
        ["Overdue tasks", metrics.overdueTasks]
      ]
    : isManager
      ? [
          ["Active projects", metrics.activeProjects],
          ["Tasks in scope", metrics.activeTasks],
          ["Awaiting review", metrics.inReviewTasks],
          ["Overdue tasks", metrics.overdueTasks],
          ["Task completion", `${metrics.completionPercent}%`]
        ]
      : [
          ["Assigned tasks", metrics.activeTasks],
          ["Pending", metrics.pendingTasks],
          ["In progress", metrics.inProgressTasks],
          ["In review", metrics.inReviewTasks],
          ["Completed", metrics.completedTasks],
          ["Personal completion", `${metrics.completionPercent}%`],
          ["Overdue tasks", metrics.overdueTasks]
        ];
  const statuses = Object.entries(dashboard.taskStatusBreakdown ?? {})
    .filter(([status]) => status !== "cancelled" || dashboard.taskStatusBreakdown[status] > 0);
  const statusTotal = statuses.reduce((sum, [, count]) => sum + count, 0);

  return (
    <div className="dashboard-content">
      <div className="welcome-line dashboard-welcome-line">
        <div>
          <p className="eyebrow">{user.role.toUpperCase()} WORKSPACE</p>
          <h1>{title}</h1>
          <p className="dashboard-description">{description}</p>
        </div>
        <div className="dashboard-quick-links">
          <Link className="secondary-button" to="/projects">Projects</Link>
          <Link className="primary-button" to={user.role === "employee" ? "/tasks/my" : "/tasks"}>Tasks</Link>
        </div>
      </div>

      <section className="dashboard-metrics" aria-label="Dashboard metrics">
        {cards.map(([label, value]) => <MetricCard key={label} label={label} value={value ?? 0} />)}
      </section>

      <div className="dashboard-panels-grid">
        <section className="panel-card dashboard-panel">
          <div className="section-heading">
            <div><p className="eyebrow">WORK STATUS</p><h2>Task breakdown</h2></div>
          </div>
          {statusTotal === 0 ? <p className="empty-state">No active tasks in this view yet.</p> : (
            <div className="dashboard-status-list">
              {statuses.map(([status, count]) => (
                <div className="dashboard-status-row" key={status}>
                  <div><span>{statusNames[status] ?? status}</span><strong>{count}</strong></div>
                  <div className="dashboard-progress-track" aria-label={`${statusNames[status]} ${count} tasks`}>
                    <span className={`dashboard-progress-fill status-fill-${statusClass(status)}`}
                      style={{ width: `${(count / statusTotal) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {isAdmin && (
            <div className="dashboard-project-breakdown">
              <h3>Project status</h3>
              {Object.entries(dashboard.projectStatusBreakdown ?? {}).map(([status, count]) => (
                <span key={status}>{status.replaceAll("_", " ")} <strong>{count}</strong></span>
              ))}
              <Link className="text-link" to="/projects">Browse projects →</Link>
            </div>
          )}
        </section>

        {isManager && (
          <section className="panel-card dashboard-panel">
            <div className="section-heading">
              <div><p className="eyebrow">DELIVERY</p><h2>Assigned projects</h2></div>
              <Link className="text-link" to="/projects">View all →</Link>
            </div>
            {dashboard.projects.length === 0 ? <p className="empty-state">No active projects are assigned to you.</p> : (
              <ul className="dashboard-project-list">
                {dashboard.projects.map((project) => (
                  <li key={project.id}>
                    <div className="dashboard-project-heading">
                      <Link to={`/projects/${project.id}`}>{project.name}</Link>
                      <span>{project.completionPercent}%</span>
                    </div>
                    <div className="dashboard-progress-track" aria-label={`${project.name} ${project.completionPercent}% complete`}>
                      <span className="dashboard-progress-fill" style={{ width: `${project.completionPercent}%` }} />
                    </div>
                    <small>{project.completedTasks} of {project.totalTasks} tasks complete · Due {dateLabel(project.dueDate)}</small>
                  </li>
                ))}
              </ul>
            )}
            {dashboard.workload.length > 0 && (
              <div className="dashboard-workload">
                <h3>Employee workload</h3>
                {dashboard.workload.map((person) => (
                  <div key={person._id}><span>{person.name}</span><strong>{person.taskCount} active tasks</strong></div>
                ))}
              </div>
            )}
          </section>
        )}

        {isAdmin && <TaskRows title="Overdue work" tasks={dashboard.overdue ?? []} emptyText="No overdue tasks." showAssignee />}
        {isManager && <TaskRows title="Awaiting review" tasks={dashboard.reviewTasks} emptyText="No tasks are waiting for review." showAssignee />}
        {!isAdmin && <TaskRows title="Upcoming deadlines" tasks={dashboard.upcomingDeadlines} emptyText="No upcoming deadlines in the next week." showAssignee={isManager} />}
        {isManager && <TaskRows title="Overdue work" tasks={dashboard.overdue} emptyText="No overdue tasks." showAssignee />}
        {!isManager && !isAdmin && <TaskRows title="My tasks" tasks={dashboard.myTasks} emptyText="You have no active assigned tasks." />}
      </div>
    </div>
  );
};

export default DashboardPage;
