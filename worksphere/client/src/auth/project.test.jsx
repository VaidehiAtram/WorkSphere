import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuthProvider from "./AuthContext.jsx";
import App from "../App.jsx";

const department = {
  id: "200000000000000000000001",
  name: "Engineering",
  description: "Product engineering",
  isActive: true
};
const manager = {
  id: "300000000000000000000001",
  name: "Manager User",
  email: "manager@example.test",
  role: "manager",
  isActive: true,
  department
};
const employee = {
  id: "400000000000000000000001",
  name: "Employee User",
  email: "employee@example.test",
  role: "employee",
  isActive: true,
  department
};
const team = {
  id: "500000000000000000000001",
  name: "Platform",
  description: "Core services",
  department,
  manager,
  members: [employee],
  isActive: true
};
const admin = {
  id: "100000000000000000000001",
  name: "Admin User",
  email: "admin@example.test",
  role: "admin"
};
const project = {
  id: "600000000000000000000001",
  name: "Platform launch",
  description: "Ship the platform release",
  department: { id: department.id, name: department.name, isActive: true },
  team: { id: team.id, name: team.name, isActive: true },
  manager: { id: manager.id, name: manager.name, email: manager.email },
  createdBy: { id: admin.id, name: admin.name },
  status: "planned",
  priority: "medium",
  startDate: "2026-03-01T00:00:00.000Z",
  dueDate: "2026-04-01T00:00:00.000Z",
  isActive: true,
  taskSummary: { count: 4, completed: 1, completionPercent: 25 }
};
const ok = (data, status = 200) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => ({ success: true, data })
});
const renderApp = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <AuthProvider><App /></AuthProvider>
  </MemoryRouter>
);
const respondToReferences = (url, user) => {
  if (url.includes("/departments?")) {
    return ok({ departments: [department], pagination: { total: 1 } });
  }
  if (url.includes("/teams?")) {
    return ok({ teams: [team], pagination: { total: 1 } });
  }
  if (url.includes("/users?")) {
    return ok({ users: user.role === "admin" ? [manager] : [], pagination: { total: 1 } });
  }
  return null;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("project management UI", () => {
  it("shows API-backed projects and applies search, filters, and pagination parameters", async () => {
    const fetchMock = vi.fn(async (url) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: manager });
      const referenceResponse = respondToReferences(requestUrl, manager);
      if (referenceResponse) return referenceResponse;
      if (requestUrl.includes("/projects?")) {
        return ok({ projects: [project], pagination: { page: 1, limit: 25, total: 1, totalPages: 1 } });
      }
      throw new Error(`Unexpected request: ${requestUrl}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/projects");

    expect(await screen.findByRole("heading", { name: "Projects" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: /platform launch/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /projects/i })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "launch" } });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "planned" } });
    fireEvent.change(screen.getAllByLabelText("Priority")[1], { target: { value: "medium" } });
    fireEvent.click(screen.getByRole("button", { name: /apply filters/i }));

    await waitFor(() => {
      const listCall = fetchMock.mock.calls.find(([url]) =>
        String(url).includes("/projects?") && String(url).includes("search=launch")
      );
      expect(listCall).toBeTruthy();
      expect(String(listCall[0])).toContain("status=planned");
      expect(String(listCall[0])).toContain("priority=medium");
      expect(String(listCall[0])).toContain("page=1");
    });
  });

  it("creates an admin project from active organizational references", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: admin });
      const referenceResponse = respondToReferences(requestUrl, admin);
      if (referenceResponse) return referenceResponse;
      if (requestUrl.includes("/projects") && options.method === "POST") {
        return ok({ project }, 201);
      }
      if (requestUrl.includes("/projects?")) {
        return ok({ projects: [], pagination: { page: 1, limit: 25, total: 0, totalPages: 0 } });
      }
      throw new Error(`Unexpected request: ${requestUrl} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/projects");

    fireEvent.change(await screen.findByLabelText("Project name"), { target: { value: "Platform launch" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Ship the platform release" } });
    fireEvent.change(screen.getAllByLabelText("Department")[0], { target: { value: department.id } });
    fireEvent.change(screen.getAllByLabelText("Team")[0], { target: { value: team.id } });
    fireEvent.change(screen.getByLabelText("Project manager"), { target: { value: manager.id } });
    fireEvent.change(screen.getAllByLabelText("Priority")[0], { target: { value: "high" } });
    fireEvent.click(screen.getByRole("button", { name: /create project/i }));

    expect((await screen.findByRole("status")).textContent).toContain("Project created.");
    await waitFor(() => {
      const createCall = fetchMock.mock.calls.find(([url, options]) =>
        String(url).endsWith("/projects") && options.method === "POST"
      );
      expect(createCall).toBeTruthy();
      expect(JSON.parse(createCall[1].body)).toMatchObject({
        name: "Platform launch",
        departmentId: department.id,
        teamId: team.id,
        managerId: manager.id,
        priority: "high"
      });
    });
  });

  it("lets administrators edit, change lifecycle, and confirm soft archiving", async () => {
    let currentProject = project;
    const fetchMock = vi.fn(async (url, options = {}) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: admin });
      const referenceResponse = respondToReferences(requestUrl, admin);
      if (referenceResponse) return referenceResponse;
      if (requestUrl.endsWith(`/projects/${project.id}`) && !options.method) {
        return ok({ project: currentProject });
      }
      if (requestUrl.endsWith(`/projects/${project.id}`) && options.method === "PATCH") {
        currentProject = { ...currentProject, ...JSON.parse(options.body), priority: "high" };
        return ok({ project: currentProject });
      }
      if (requestUrl.endsWith(`/projects/${project.id}/status`) && options.method === "PATCH") {
        currentProject = { ...currentProject, status: JSON.parse(options.body).status };
        return ok({ project: currentProject });
      }
      if (requestUrl.endsWith(`/projects/${project.id}/archive`) && options.method === "PATCH") {
        currentProject = { ...currentProject, isActive: false };
        return ok({ project: currentProject });
      }
      throw new Error(`Unexpected request: ${requestUrl} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    renderApp(`/projects/${project.id}`);

    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Platform launch v2" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));
    expect((await screen.findByRole("status")).textContent).toContain("Project updated.");

    fireEvent.change(screen.getByLabelText("Project status"), { target: { value: "active" } });
    fireEvent.click(screen.getByRole("button", { name: /update status/i }));
    expect((await screen.findByRole("status")).textContent).toContain("Project status updated.");

    fireEvent.click(screen.getByRole("button", { name: /archive project/i }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(await screen.findByText("Archived")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Project archived.");
  });

  it("keeps employee project details read-only and has no project mutation controls", async () => {
    const fetchMock = vi.fn(async (url) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: employee });
      if (requestUrl.endsWith(`/projects/${project.id}`)) return ok({ project });
      throw new Error(`Unexpected request: ${requestUrl}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp(`/projects/${project.id}`);

    expect(await screen.findByRole("heading", { name: project.name })).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("25%")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /save changes|update status|archive project/i })).toBeNull();
    expect(fetchMock.mock.calls.some(([, options]) => ["POST", "PATCH"].includes(options?.method))).toBe(false);
  });
});
