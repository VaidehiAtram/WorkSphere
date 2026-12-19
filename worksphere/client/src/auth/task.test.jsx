import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuthProvider from "./AuthContext.jsx";
import App from "../App.jsx";

const department = { id: "200000000000000000000001", name: "Engineering", isActive: true };
const manager = {
  id: "300000000000000000000001", name: "Manager", email: "manager@example.test",
  role: "manager", isActive: true, department
};
const employee = {
  id: "400000000000000000000001", name: "Employee", email: "employee@example.test",
  role: "employee", isActive: true, department
};
const previousEmployee = {
  id: "400000000000000000000009",
  name: "Previous Employee",
  email: "previous@example.test",
  role: "employee",
  isActive: true,
  department
};
const admin = { id: "100000000000000000000001", name: "Admin", email: "admin@example.test", role: "admin" };
const team = {
  id: "500000000000000000000001",
  name: "Platform",
  members: [employee, previousEmployee],
  isActive: true
};
const project = {
  id: "600000000000000000000001",
  name: "Release project",
  team,
  isActive: true
};
const task = {
  id: "700000000000000000000001", title: "Prepare release", description: "Release checklist",
  project, team, assignee: employee, createdBy: manager, status: "in_progress", priority: "high",
  dueDate: "2026-12-30T00:00:00.000Z", blockedReason: "", isActive: true, isOverdue: false
};
const ok = (data, status = 200) => ({
  status, ok: status >= 200 && status < 300,
  json: async () => ({ success: true, data })
});
const renderApp = (path) => render(
  <MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>
);
const respondToLookups = (url, role) => {
  if (url.includes("/projects?")) return ok({ projects: [project], pagination: { total: 1 } });
  if (url.includes("/users?")) return ok({
    users: role === "admin" || role === "manager" ? [employee] : [],
    pagination: { total: 1 }
  });
  return null;
};

afterEach(() => vi.unstubAllGlobals());

describe("task management UI", () => {
  it("shows assigned employee work and submits a review transition", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: employee });
      if (requestUrl.includes("/tasks/my?")) {
        return ok({ tasks: [task], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } });
      }
      if (requestUrl.endsWith(`/tasks/${task.id}/status`) && options.method === "PATCH") {
        return ok({ task: { ...task, status: "in_review" } });
      }
      throw new Error(`Unexpected request: ${requestUrl}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/tasks/my");

    expect(await screen.findByRole("heading", { name: "My Tasks" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: task.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: /my tasks/i })).toBeTruthy();
    fireEvent.change(screen.getAllByLabelText("Move to")[0], {
      target: { value: "in_review" }
    });
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url, opts]) =>
        String(url).endsWith(`/tasks/${task.id}/status`) && opts.method === "PATCH"
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(call[1].body)).toEqual({ status: "in_review" });
    });
  });

  it("creates tasks using live project and eligible-user references", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: admin });
      if (requestUrl.endsWith(`/teams/${team.id}`)) return ok({ team });
      const lookup = respondToLookups(requestUrl, admin.role);
      if (lookup) return lookup;
      if (requestUrl.endsWith("/tasks") && options.method === "POST") return ok({ task }, 201);
      if (requestUrl.includes("/tasks?")) return ok({
        tasks: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 0 }
      });
      throw new Error(`Unexpected request: ${requestUrl} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/tasks");

    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Prepare release" } });
    fireEvent.change(screen.getAllByLabelText("Project")[0], { target: { value: project.id } });
    await screen.findByRole("option", { name: employee.name });
    fireEvent.change(screen.getByLabelText("Assignee"), { target: { value: employee.id } });
    fireEvent.change(screen.getAllByLabelText("Priority")[0], { target: { value: "high" } });
    fireEvent.click(screen.getByRole("button", { name: /create task/i }));
    expect((await screen.findByRole("status")).textContent).toContain("Task created.");
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url, options]) =>
        String(url).endsWith("/tasks") && options.method === "POST"
      );
      expect(JSON.parse(call[1].body)).toMatchObject({
        title: "Prepare release", projectId: project.id, assigneeId: employee.id, priority: "high"
      });
    });
  });

  it("allows managers to edit task details and reassign tasks", async () => {
    let currentTask = {
      ...task,
      assignee: previousEmployee
    };
    const fetchMock = vi.fn(async (url, options = {}) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: manager });
      if (requestUrl.endsWith(`/teams/${team.id}`)) return ok({ team });
      const lookup = respondToLookups(requestUrl, manager.role);
      if (lookup) return lookup;
      if (requestUrl.endsWith(`/tasks/${task.id}`) && !options.method) return ok({ task: currentTask });
      if (requestUrl.endsWith(`/tasks/${task.id}`) && options.method === "PATCH") {
        currentTask = { ...currentTask, ...JSON.parse(options.body) };
        return ok({ task: currentTask });
      }
      if (requestUrl.endsWith(`/tasks/${task.id}/assignment`) && options.method === "PATCH") {
        currentTask = { ...currentTask, assignee: employee };
        return ok({ task: currentTask });
      }
      throw new Error(`Unexpected request: ${requestUrl} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp(`/tasks/${task.id}`);

    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "Prepare release v2" } });
    fireEvent.click(screen.getByRole("button", { name: /save details/i }));
    expect((await screen.findByRole("status")).textContent).toContain("Task details updated.");
    fireEvent.change(screen.getByLabelText("Assignee"), { target: { value: employee.id } });
    fireEvent.click(screen.getByRole("button", { name: /reassign task/i }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, options]) =>
      options.method === "PATCH" && options.body?.includes(employee.id)
    )).toBe(true));
  });
});
