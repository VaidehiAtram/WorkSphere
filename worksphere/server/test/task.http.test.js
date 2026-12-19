import assert from "node:assert/strict";
import { once } from "node:events";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import errorHandler from "../src/middleware/errorHandler.js";
import createTaskRoutes from "../src/routes/taskRoutes.js";

const secret = "task-http-test-secret-long-enough";
const origin = "http://localhost:5173";
const users = {
  admin: { _id: "100000000000000000000001", role: "admin", isActive: true },
  manager: { _id: "100000000000000000000002", role: "manager", isActive: true },
  employee: { _id: "100000000000000000000003", role: "employee", isActive: true }
};
const makeServer = async (callback) => {
  const seen = [];
  const taskService = {
    list: async (_user, filters) => {
      seen.push(filters);
      return { tasks: [], pagination: { ...filters, total: 0, totalPages: 0 } };
    },
    getById: async (_user, id) => ({ id }),
    create: async (_user, input) => ({ id: "700000000000000000000001", ...input }),
    update: async (_user, id, changes) => ({ id, ...changes }),
    assign: async (_user, id, assigneeId) => ({ id, assigneeId }),
    updateStatus: async (_user, id, status) => ({ id, status }),
    archive: async (_user, id) => ({ id, isActive: false })
  };
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  const config = { jwtSecret: secret, cookieName: "task_http", clientOrigin: origin };
  const authService = { getActiveUser: async (id) => users[id] };
  app.use("/api/v1/tasks", createTaskRoutes({ authService, taskService, config }));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/v1/tasks`;
  const request = (path, { user, method = "GET", body } = {}) => fetch(`${base}${path}`, {
    method,
    headers: {
      ...(user ? { Cookie: `task_http=${jwt.sign({ sub: user }, secret, { expiresIn: "5m" })}` } : {}),
      ...(method !== "GET" ? { Origin: origin } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  try {
    await callback({ request, seen });
  } finally {
    server.close();
    await once(server, "close");
  }
};

test("Express 5 task queries validate defaults, coercion and filters over HTTP", async () => {
  await makeServer(async ({ request, seen }) => {
    const defaults = await request("/", { user: "admin" });
    assert.equal(defaults.status, 200);
    assert.deepEqual(seen[0], { page: 1, limit: 25 });
    const params = new URLSearchParams({
      page: "3", limit: "8", search: "  release ", status: "in_review",
      priority: "critical", projectId: "600000000000000000000001", overdue: "true"
    });
    const filtered = await request(`/?${params}`, { user: "manager" });
    assert.equal(filtered.status, 200);
    assert.deepEqual(seen[1], {
      page: 3, limit: 8, search: "release", status: "in_review",
      priority: "critical", projectId: "600000000000000000000001", overdue: "true"
    });
    const my = await request(`/my?page=2`, { user: "employee" });
    assert.equal(my.status, 200);
    assert.deepEqual(seen[2], { page: 2, limit: 25 });
  });
});

test("Task routes preserve authentication, role gates, and strict HTTP validation", async () => {
  await makeServer(async ({ request }) => {
    assert.equal((await request("/")).status, 401);
    const badQuery = await request("/?limit=101", { user: "admin" });
    assert.equal(badQuery.status, 400);
    assert.equal((await badQuery.json()).error.code, "VALIDATION_ERROR");
    const forbiddenCreate = await request("/", {
      user: "employee", method: "POST", body: { title: "Work" }
    });
    assert.equal(forbiddenCreate.status, 403);
    const invalidCreate = await request("/", {
      user: "manager",
      method: "POST",
      body: { title: "Work", projectId: "bad", assigneeId: "bad" }
    });
    assert.equal(invalidCreate.status, 400);
    assert.equal((await invalidCreate.json()).error.code, "VALIDATION_ERROR");
    const status = await request("/700000000000000000000001/status", {
      user: "employee",
      method: "PATCH",
      body: { status: "blocked" }
    });
    assert.equal(status.status, 400);
    const genericStatus = await request("/700000000000000000000001", {
      user: "manager", method: "PATCH", body: { status: "done" }
    });
    assert.equal(genericStatus.status, 400);
  });
});
