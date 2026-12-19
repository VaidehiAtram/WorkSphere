import assert from "node:assert/strict";
import { once } from "node:events";
import cookieParser from "cookie-parser";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import errorHandler from "../src/middleware/errorHandler.js";
import createProjectRoutes from "../src/routes/projectRoutes.js";

const jwtSecret = "project-http-test-secret-long-enough";
const clientOrigin = "http://localhost:5173";
const users = {
  "admin-test": { _id: "100000000000000000000001", role: "admin", isActive: true },
  "manager-test": { _id: "100000000000000000000002", role: "manager", isActive: true },
  "employee-test": { _id: "100000000000000000000003", role: "employee", isActive: true }
};

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  const seenQueries = [];
  const projectService = {
    list: async (_user, query) => {
      seenQueries.push(query);
      return {
        projects: [],
        pagination: {
          page: query.page,
          limit: query.limit,
          total: 0,
          totalPages: 0
        }
      };
    },
    getById: async (_user, id) => ({ id }),
    create: async (user, input) => ({ id: "600000000000000000000001", ...input, requestedBy: user.role }),
    update: async (_user, id, changes) => ({ id, ...changes }),
    updateStatus: async (_user, id, status) => ({ id, status }),
    archive: async (id) => ({ id, isActive: false })
  };
  const authService = {
    getActiveUser: async (id) => users[id]
  };
  const config = { jwtSecret, cookieName: "project_test", clientOrigin };
  app.use("/api/v1/projects", createProjectRoutes({ authService, projectService, config }));
  app.use(errorHandler);
  return { app, seenQueries };
};

const runHttp = async (callback) => {
  const { app, seenQueries } = makeApp();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/projects`;
  const tokenFor = (id) => jwt.sign({ sub: id }, jwtSecret, { expiresIn: "5m" });
  const request = (path, { user, method = "GET", body } = {}) => fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(user ? { Cookie: `project_test=${tokenFor(user)}` } : {}),
      ...(method !== "GET" ? { Origin: clientOrigin } : {}),
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  try {
    await callback({ request, seenQueries });
  } finally {
    server.close();
    await once(server, "close");
  }
};

test("Express 5 project listing validates defaults, coercion, search and filters over HTTP", async () => {
  await runHttp(async ({ request, seenQueries }) => {
    const defaultResponse = await request("/", { user: "admin-test" });
    assert.equal(defaultResponse.status, 200);
    const defaultBody = await defaultResponse.json();
    assert.deepEqual(defaultBody.data.pagination, {
      page: 1,
      limit: 25,
      total: 0,
      totalPages: 0
    });

    const query = new URLSearchParams({
      page: "3",
      limit: "7",
      search: "  roadmap  ",
      status: "active",
      priority: "high",
      isActive: "archived"
    });
    const filtered = await request(`/?${query}`, { user: "admin-test" });
    assert.equal(filtered.status, 200);
    assert.deepEqual(seenQueries[1], {
      page: 3,
      limit: 7,
      search: "roadmap",
      status: "active",
      priority: "high",
      isActive: "archived"
    });
  });
});

test("Express 5 project HTTP routes retain validation and auth error behavior", async () => {
  await runHttp(async ({ request }) => {
    const noSession = await request("/");
    assert.equal(noSession.status, 401);

    const invalidQuery = await request("/?limit=101", { user: "admin-test" });
    assert.equal(invalidQuery.status, 400);
    const invalidQueryBody = await invalidQuery.json();
    assert.equal(invalidQueryBody.error.code, "VALIDATION_ERROR");

    const employeeMutation = await request("/", {
      user: "employee-test",
      method: "POST",
      body: {}
    });
    assert.equal(employeeMutation.status, 403);

    const invalidBody = await request("/", {
      user: "admin-test",
      method: "POST",
      body: { name: "X" }
    });
    assert.equal(invalidBody.status, 400);
    assert.equal((await invalidBody.json()).error.code, "VALIDATION_ERROR");

    const validCreate = await request("/", {
      user: "manager-test",
      method: "POST",
      body: {
        name: "Team roadmap",
        departmentId: "200000000000000000000001",
        teamId: "300000000000000000000001",
        status: "planned",
        priority: "medium"
      }
    });
    assert.equal(validCreate.status, 201);
    assert.equal((await validCreate.json()).data.project.requestedBy, "manager");
  });
});
