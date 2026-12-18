import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuthProvider from "./AuthContext.jsx";
import App from "../App.jsx";

const admin = {
  id: "100000000000000000000001",
  name: "Admin User",
  email: "admin@example.test",
  role: "admin"
};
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
const teamBase = {
  id: "500000000000000000000001",
  name: "Platform",
  description: "Core services",
  department,
  manager,
  members: [],
  isActive: true
};
const response = (status, data) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data
});
const ok = (data, status = 200) =>
  response(status, { success: true, data });
const renderApp = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("organization management UI", () => {
  it("navigates to the real, filtered user directory and sends cookie credentials", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).endsWith("/auth/me")) return ok({ user: admin });
      if (String(url).includes("/teams?")) return ok({ teams: [], pagination: { total: 0 } });
      if (String(url).includes("/users?")) {
        return ok({
          users: [{
            ...employee,
            department,
            teams: [{ id: teamBase.id, name: teamBase.name, role: "member", isActive: true }]
          }],
          pagination: { page: 1, limit: 25, total: 1, totalPages: 1 }
        });
      }
      if (String(url).includes("/departments?")) {
        return ok({ departments: [department], pagination: { total: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/admin/dashboard");

    fireEvent.click(await screen.findByRole("link", { name: /people/i }));
    expect(await screen.findByRole("heading", { name: /user directory/i })).toBeTruthy();
    expect(await screen.findByRole("link", { name: /employee user/i })).toBeTruthy();
    const listCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/users?"));
    expect(listCall[1].credentials).toBe("include");
  });

  it("creates a department through the API and reports success", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (String(url).endsWith("/auth/me")) return ok({ user: admin });
      if (String(url).includes("/teams?")) return ok({ teams: [], pagination: { total: 0 } });
      if (String(url).includes("/departments") && options.method === "POST") {
        return ok({ department: { ...department, name: "Customer Success" } }, 201);
      }
      if (String(url).includes("/departments?") || String(url).endsWith("/departments")) {
        return ok({ departments: [], pagination: { page: 1, limit: 25, total: 0, totalPages: 0 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderApp("/departments");

    fireEvent.change(await screen.findByLabelText(/department name/i), {
      target: { value: "Customer Success" }
    });
    fireEvent.click(screen.getByRole("button", { name: /create department/i }));

    expect((await screen.findByRole("status")).textContent).toMatch(/department created/i);
    expect(fetchMock.mock.calls.some(
      ([url, options]) => String(url).endsWith("/departments") && options.method === "POST"
    )).toBe(true);
  });

  it("adds and removes a team member with confirmation using live team APIs", async () => {
    let members = [];
    const team = () => ({ ...teamBase, members });
    const fetchMock = vi.fn(async (url, options = {}) => {
      const requestUrl = String(url);
      if (requestUrl.endsWith("/auth/me")) return ok({ user: admin });
      if (requestUrl.endsWith(`/teams/${teamBase.id}`)) return ok({ team: team() });
      if (requestUrl.includes("/departments?")) {
        return ok({ departments: [department], pagination: { total: 1 } });
      }
      if (requestUrl.includes("/users?")) {
        return ok({
          users: requestUrl.includes("role=manager") ? [manager] : [employee],
          pagination: { total: 1 }
        });
      }
      if (requestUrl.endsWith(`/teams/${teamBase.id}/members`) && options.method === "POST") {
        members = [employee];
        return ok({ team: team() });
      }
      if (requestUrl.endsWith(`/teams/${teamBase.id}/members/${employee.id}`) && options.method === "DELETE") {
        members = [];
        return ok({ team: team() });
      }
      throw new Error(`Unexpected request: ${requestUrl} ${options.method}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => true));
    renderApp(`/teams/${teamBase.id}`);

    fireEvent.change(await screen.findByLabelText(/add employee/i), {
      target: { value: employee.id }
    });
    fireEvent.click(screen.getByRole("button", { name: /add member/i }));
    expect(await screen.findByRole("link", { name: /employee user/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /remove/i }));
    expect(await screen.findByText(/no members assigned/i)).toBeTruthy();
    expect(globalThis.confirm).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(
        ([url, options]) => String(url).endsWith(`/teams/${teamBase.id}/members/${employee.id}`) &&
          options.method === "DELETE"
      )).toBe(true);
    });
  });
});
