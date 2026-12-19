import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuthProvider from "./AuthContext.jsx";
import App from "../App.jsx";
import { resolveApiBaseUrl } from "./authApi.js";

const userByRole = (role) => ({
  id: `user-${role}`,
  name: `${role[0].toUpperCase()}${role.slice(1)} User`,
  email: `${role}@example.test`,
  role
});

const jsonResponse = (status, data) =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => data
  });

const dashboardResponse = (role) => jsonResponse(200, {
  success: true,
  data: {
    dashboard: {
      role,
      metrics: {
        activeUsers: 1,
        activeDepartments: 1,
        activeTeams: 1,
        activeProjects: 0,
        activeTasks: 0,
        pendingTasks: 0,
        inProgressTasks: 0,
        inReviewTasks: 0,
        completedTasks: 0,
        completionPercent: 0,
        overdueTasks: 0
      },
      taskStatusBreakdown: {},
      projectStatusBreakdown: {},
      projects: [],
      workload: [],
      reviewTasks: [],
      overdue: [],
      upcomingDeadlines: [],
      myTasks: []
    }
  }
});

const renderApp = (path = "/login") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("WorkSphere authentication UI", () => {
  it("uses localhost only in development and requires HTTPS API configuration in production", () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe("http://localhost:5000/api/v1");
    expect(resolveApiBaseUrl(undefined, true)).toBeNull();
    expect(() =>
      resolveApiBaseUrl("http://api.example.test/api/v1", true)
    ).toThrow(/HTTPS in production/i);
    expect(resolveApiBaseUrl("https://api.example.test/api/v1/", true)).toBe(
      "https://api.example.test/api/v1"
    );
    expect(() =>
      resolveApiBaseUrl("https://user:password@api.example.test/api/v1", true)
    ).toThrow(/must not contain credentials/i);
  });

  it("validates the login form before making an API request", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(401, {
        success: false,
        error: { message: "Authentication required" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    renderApp();

    await screen.findByRole("heading", { name: /sign in to your workspace/i });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText(/valid work email/i)).toBeTruthy();
    expect(screen.getByText(/enter your password/i)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/auth\/me$/);
  });

  it("submits credentials with cookie credentials and redirects by server role", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (String(url).endsWith("/auth/me")) {
        return jsonResponse(401, {
          success: false,
          error: { message: "Authentication required" }
        });
      }

      if (String(url).endsWith("/auth/login")) {
        return jsonResponse(200, {
          success: true,
          data: { user: userByRole("manager") }
        });
      }
      if (String(url).endsWith("/dashboard")) return dashboardResponse("manager");

      throw new Error(`Unexpected request: ${url} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp();

    await screen.findByRole("heading", { name: /sign in to your workspace/i });
    fireEvent.change(screen.getByLabelText(/work email/i), {
      target: { value: "manager@example.test" }
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "strong-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("heading", { name: /your team, in focus/i })).toBeTruthy();
    const loginCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/auth/login"));
    expect(loginCall[1].credentials).toBe("include");
    expect(loginCall[1].body).toContain("manager@example.test");
  });

  it("restores an existing employee session and routes to the employee dashboard", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).endsWith("/auth/me")) {
          return jsonResponse(200, {
            success: true,
            data: { user: userByRole("employee") }
          });
        }
        return dashboardResponse("employee");
      })
    );
    renderApp("/");

    expect(await screen.findByRole("heading", { name: /your work, in sync/i })).toBeTruthy();
    expect(screen.getByText(/employee workspace/i)).toBeTruthy();
  });

  it("redirects an authenticated non-admin away from admin account creation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).endsWith("/auth/me")) {
          return jsonResponse(200, {
            success: true,
            data: { user: userByRole("employee") }
          });
        }
        return dashboardResponse("employee");
      })
    );
    renderApp("/admin/users/new");

    expect(await screen.findByRole("heading", { name: /your work, in sync/i })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /add a teammate/i })).toBeNull();
  });

  it("redirects a manager from the admin dashboard to their own dashboard", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).endsWith("/auth/me")) {
          return jsonResponse(200, {
            success: true,
            data: { user: userByRole("manager") }
          });
        }
        return dashboardResponse("manager");
      })
    );
    renderApp("/admin/dashboard");

    expect(await screen.findByRole("heading", { name: /your team, in focus/i })).toBeTruthy();
  });

  it("allows an admin to create a role account through the protected API", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (String(url).endsWith("/auth/me")) {
        return jsonResponse(200, {
          success: true,
          data: { user: userByRole("admin") }
        });
      }

      if (String(url).includes("/departments")) {
        return jsonResponse(200, {
          success: true,
          data: { departments: [], pagination: { total: 0 } }
        });
      }

      if (String(url).includes("/teams")) {
        return jsonResponse(200, {
          success: true,
          data: { teams: [], pagination: { total: 0 } }
        });
      }

      if (String(url).endsWith("/users") && options.method === "POST") {
        return jsonResponse(201, {
          success: true,
          data: { user: userByRole("employee") }
        });
      }

      throw new Error(`Unexpected request: ${url} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/admin/dashboard");

    fireEvent.click(await screen.findByRole("link", { name: /add teammate/i }));
    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "New Teammate" }
    });
    fireEvent.change(screen.getByLabelText(/work email/i), {
      target: { value: "new@example.test" }
    });
    fireEvent.change(screen.getByLabelText(/temporary password/i), {
      target: { value: "a-secure-password-123" }
    });
    fireEvent.change(screen.getByLabelText(/workspace role/i), {
      target: { value: "manager" }
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("status")).toBeTruthy();
    const createCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/users"));
    expect(createCall[1].credentials).toBe("include");
    expect(JSON.parse(createCall[1].body).role).toBe("manager");
  });

  it("clears the session on successful logout and returns to login", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (String(url).endsWith("/auth/me")) {
        return jsonResponse(200, {
          success: true,
          data: { user: userByRole("employee") }
        });
      }
      if (String(url).endsWith("/auth/logout") && options.method === "POST") {
        return jsonResponse(200, { success: true, data: { message: "Logged out" } });
      }
      if (String(url).endsWith("/teams?page=1&limit=6&status=active")) {
        return jsonResponse(200, {
          success: true,
          data: { teams: [], pagination: { total: 0 } }
        });
      }
      throw new Error(`Unexpected request: ${url} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/employee/dashboard");

    fireEvent.click(await screen.findByRole("button", { name: /sign out/i }));
    expect(await screen.findByRole("heading", { name: /sign in to your workspace/i })).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/auth/logout"))).toBe(true);
  });

  it("shows a recoverable connection error when session restoration fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline");
    }));
    renderApp();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /try again/i })).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: /sign in/i })).toBeNull();
  });
});
