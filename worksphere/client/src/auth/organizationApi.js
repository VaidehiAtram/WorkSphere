import { apiRequest } from "./authApi.js";

const queryString = (filters = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
};

const send = (method, body) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});

export const organizationApi = {
  dashboard: {
    get: () => apiRequest("/dashboard")
  },
  users: {
    list: (filters) => apiRequest(`/users${queryString(filters)}`),
    get: (id) => apiRequest(`/users/${encodeURIComponent(id)}`),
    getSelf: () => apiRequest("/users/me"),
    updateSelf: (input) => apiRequest("/users/me", send("PATCH", input)),
    update: (id, input) =>
      apiRequest(`/users/${encodeURIComponent(id)}`, send("PATCH", input)),
    setStatus: (id, isActive) =>
      apiRequest(
        `/users/${encodeURIComponent(id)}/status`,
        send("PATCH", { isActive })
      )
  },
  departments: {
    list: (filters) => apiRequest(`/departments${queryString(filters)}`),
    get: (id) => apiRequest(`/departments/${encodeURIComponent(id)}`),
    create: (input) => apiRequest("/departments", send("POST", input)),
    update: (id, input) =>
      apiRequest(`/departments/${encodeURIComponent(id)}`, send("PATCH", input)),
    archive: (id) =>
      apiRequest(`/departments/${encodeURIComponent(id)}/archive`, send("PATCH", {}))
  },
  teams: {
    list: (filters) => apiRequest(`/teams${queryString(filters)}`),
    get: (id) => apiRequest(`/teams/${encodeURIComponent(id)}`),
    create: (input) => apiRequest("/teams", send("POST", input)),
    update: (id, input) =>
      apiRequest(`/teams/${encodeURIComponent(id)}`, send("PATCH", input)),
    setManager: (id, managerId) =>
      apiRequest(
        `/teams/${encodeURIComponent(id)}/manager`,
        send("PUT", { managerId })
      ),
    addMember: (id, userId) =>
      apiRequest(
        `/teams/${encodeURIComponent(id)}/members`,
        send("POST", { userId })
      ),
    removeMember: (id, userId) =>
      apiRequest(
        `/teams/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      ),
    archive: (id) =>
      apiRequest(`/teams/${encodeURIComponent(id)}/archive`, send("PATCH", {}))
  },
  projects: {
    list: (filters) => apiRequest(`/projects${queryString(filters)}`),
    get: (id) => apiRequest(`/projects/${encodeURIComponent(id)}`),
    create: (input) => apiRequest("/projects", send("POST", input)),
    update: (id, input) =>
      apiRequest(`/projects/${encodeURIComponent(id)}`, send("PATCH", input)),
    updateStatus: (id, status) =>
      apiRequest(`/projects/${encodeURIComponent(id)}/status`, send("PATCH", { status })),
    archive: (id) =>
      apiRequest(`/projects/${encodeURIComponent(id)}/archive`, send("PATCH", {}))
  },
  tasks: {
    list: (filters) => apiRequest(`/tasks${queryString(filters)}`),
    listMine: (filters) => apiRequest(`/tasks/my${queryString(filters)}`),
    get: (id) => apiRequest(`/tasks/${encodeURIComponent(id)}`),
    create: (input) => apiRequest("/tasks", send("POST", input)),
    update: (id, input) =>
      apiRequest(`/tasks/${encodeURIComponent(id)}`, send("PATCH", input)),
    assign: (id, assigneeId) =>
      apiRequest(`/tasks/${encodeURIComponent(id)}/assignment`, send("PATCH", { assigneeId })),
    updateStatus: (id, status, blockedReason) =>
      apiRequest(`/tasks/${encodeURIComponent(id)}/status`, send("PATCH", {
        status,
        ...(blockedReason ? { blockedReason } : {})
      })),
    archive: (id) =>
      apiRequest(`/tasks/${encodeURIComponent(id)}/archive`, send("PATCH", {}))
  }
};
