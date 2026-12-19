import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuthProvider from "./AuthContext.jsx";
import App from "../App.jsx";

const user = (role) => ({
  id: `user-${role}`,
  name: `${role[0].toUpperCase()}${role.slice(1)} User`,
  email: `${role}@example.test`,
  role
});

const response = (data, status = 200) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data
});

const dashboardFor = (role) => ({
  role,
  metrics: role === "admin"
    ? {
        activeUsers: 14,
        activeDepartments: 3,
        activeTeams: 5,
        activeProjects: 4,
        activeTasks: 9,
        completionPercent: 33.3,
        overdueTasks: 2
      }
    : role === "manager"
      ? {
          activeProjects: 1,
          activeTasks: 3,
          inReviewTasks: 1,
          overdueTasks: 0,
          completionPercent: 50
        }
      : {
          activeTasks: 2,
          pendingTasks: 1,
          inProgressTasks: 1,
          inReviewTasks: 0,
          completedTasks: 1,
          completionPercent: 50,
          overdueTasks: 0
        },
  taskStatusBreakdown: { todo: 1, in_progress: 1, in_review: 0, blocked: 0, done: 1, cancelled: 0 },
  projectStatusBreakdown: { active: 3, completed: 1 },
  projects: [{
    id: "project-1",
    name: "Launch",
    status: "active",
    completionPercent: 50,
    completedTasks: 1,
    totalTasks: 2,
    dueDate: "2026-12-25"
  }],
  workload: [{ _id: "employee-1", name: "Employee User", taskCount: 2 }],
  reviewTasks: [{
    id: "review-1",
    title: "Review copy",
    status: "in_review",
    project: { id: "project-1", name: "Launch" },
    dueDate: null
  }],
  overdue: [],
  upcomingDeadlines: [],
  myTasks: [{
    id: "task-1",
    title: "Prepare release notes",
    status: "todo",
    project: { id: "project-1", name: "Launch" },
    dueDate: null
  }]
});

const renderApp = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <AuthProvider><App /></AuthProvider>
  </MemoryRouter>
);

const mockDashboardFetch = (role, data = dashboardFor(role)) => {
  const fetchMock = vi.fn(async (url) => {
    if (String(url).endsWith("/auth/me")) {
      return response({ success: true, data: { user: user(role) } });
    }
    if (String(url).endsWith("/dashboard")) {
      return response({ success: true, data: { dashboard: data } });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

describe("role-based dashboards", () => {
  it("renders organization metrics and project status from the dashboard API", async () => {
    const fetchMock = mockDashboardFetch("admin");
    renderApp("/admin/dashboard");

    expect(await screen.findByRole("heading", { name: "Organization overview" })).toBeTruthy();
    expect(screen.getByText("14")).toBeTruthy();
    expect(screen.getByText("Active users")).toBeTruthy();
    expect(screen.getByText("33.3%")).toBeTruthy();
    expect(screen.getByText("Project status")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/dashboard"))).toBe(true);
  });

  it("renders manager project progress, workload and review tasks from live data", async () => {
    mockDashboardFetch("manager");
    renderApp("/manager/dashboard");

    expect(await screen.findByRole("heading", { name: "Your team, in focus" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Launch" }).getAttribute("href")).toBe("/projects/project-1");
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(screen.getByText("Employee workload")).toBeTruthy();
    expect(screen.getByText("Review copy")).toBeTruthy();
  });

  it("renders employee task metrics and links to assigned work", async () => {
    mockDashboardFetch("employee");
    renderApp("/employee/dashboard");

    expect(await screen.findByRole("heading", { name: "Your work, in sync" })).toBeTruthy();
    expect(screen.getByText("Personal completion")).toBeTruthy();
    expect(screen.getByText("Prepare release notes")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Prepare release notes" }).getAttribute("href")).toBe("/tasks/task-1");
  });

  it("shows loading and API errors without substituting invented dashboard data", async () => {
    let rejectDashboard;
    const fetchMock = vi.fn((url) => {
      if (String(url).endsWith("/auth/me")) {
        return Promise.resolve(response({ success: true, data: { user: user("employee") } }));
      }
      if (String(url).endsWith("/dashboard")) {
        return new Promise((_resolve, reject) => { rejectDashboard = reject; });
      }
      return Promise.reject(new Error(`Unexpected request: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/employee/dashboard");

    expect((await screen.findByRole("status")).textContent).toContain("Loading your dashboard");
    rejectDashboard(new Error("Dashboard unavailable"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not complete|unable to reach/i);
    expect(screen.queryByText("Assigned tasks")).toBeNull();
  });
});
