import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { test } from "node:test";
import createDepartmentController from "../src/controllers/departmentController.js";
import createTeamController from "../src/controllers/teamController.js";
import createUserController from "../src/controllers/userController.js";
import errorHandler from "../src/middleware/errorHandler.js";
import validateRequest from "../src/middleware/validateRequest.js";
import { z } from "zod";
import { departmentListQuerySchema } from "../src/validators/departmentValidators.js";
import { teamListQuerySchema } from "../src/validators/teamValidators.js";
import { userDirectoryQuerySchema } from "../src/validators/userValidators.js";

const departmentId = "200000000000000000000001";

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: "100000000000000000000001", role: "admin" };
    next();
  });

  const queries = {};
  const userController = createUserController(null, {
    list: async (_user, filters) => {
      queries.users = filters;
      return { filters };
    }
  });
  const departmentController = createDepartmentController({
    list: async (_user, filters) => {
      queries.departments = filters;
      return { filters };
    }
  });
  const teamController = createTeamController({
    list: async (_user, filters) => {
      queries.teams = filters;
      return { filters };
    }
  });

  app.get(
    "/users",
    validateRequest(userDirectoryQuerySchema, "query"),
    userController.list
  );
  app.get(
    "/departments",
    validateRequest(departmentListQuerySchema, "query"),
    departmentController.list
  );
  app.get(
    "/teams",
    validateRequest(teamListQuerySchema, "query"),
    teamController.list
  );
  app.get(
    "/probe",
    validateRequest(userDirectoryQuerySchema, "query"),
    (req, res) => res.json({
      originalPage: req.query.page,
      validatedPage: req.validatedQuery.page
    })
  );
  app.post(
    "/body",
    validateRequest(z.object({ name: z.string().trim() })),
    (req, res) => res.json({ body: req.body })
  );
  app.use(errorHandler);

  return { app, queries };
};

const withHttpApp = async (callback) => {
  const { app, queries } = makeApp();
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`, queries);
  } finally {
    server.close();
    await once(server, "close");
  }
};

const getJson = async (baseUrl, path) => {
  const response = await fetch(`${baseUrl}${path}`);
  return { status: response.status, body: await response.json() };
};

test("Express 5 HTTP directory routes use Zod pagination defaults", async () => {
  await withHttpApp(async (baseUrl, queries) => {
    for (const resource of ["users", "departments", "teams"]) {
      const { status, body } = await getJson(baseUrl, `/${resource}`);
      assert.equal(status, 200);
      assert.deepEqual(body.data.filters, { page: 1, limit: 25 });
      assert.deepEqual(queries[resource], { page: 1, limit: 25 });
    }
  });
});

test("Express 5 HTTP routes pass coerced, trimmed search and filters to list controllers", async () => {
  await withHttpApp(async (baseUrl, queries) => {
    const userQuery = new URLSearchParams({
      page: "2",
      limit: "7",
      search: "  person@example.test  ",
      role: "manager",
      status: "inactive",
      departmentId
    });
    const userResult = await getJson(baseUrl, `/users?${userQuery}`);
    assert.equal(userResult.status, 200);
    assert.deepEqual(queries.users, {
      page: 2,
      limit: 7,
      search: "person@example.test",
      role: "manager",
      status: "inactive",
      departmentId
    });

    const departmentResult = await getJson(
      baseUrl,
      "/departments?page=3&limit=9&search=%20Engineering%20&status=active"
    );
    assert.equal(departmentResult.status, 200);
    assert.deepEqual(queries.departments, {
      page: 3,
      limit: 9,
      search: "Engineering",
      status: "active"
    });

    const teamResult = await getJson(
      baseUrl,
      `/teams?page=4&limit=11&search=%20Platform%20&status=inactive&departmentId=${departmentId}`
    );
    assert.equal(teamResult.status, 200);
    assert.deepEqual(queries.teams, {
      page: 4,
      limit: 11,
      search: "Platform",
      departmentId,
      status: "inactive"
    });
  });
});

test("Express 5 HTTP query validation rejects invalid values with the existing error envelope", async () => {
  await withHttpApp(async (baseUrl) => {
    for (const path of [
      "/users?page=0",
      "/departments?limit=101",
      "/teams?status=unknown",
      "/users?unexpected=value"
    ]) {
      const { status, body } = await getJson(baseUrl, path);
      assert.equal(status, 400);
      assert.equal(body.success, false);
      assert.equal(body.error.code, "VALIDATION_ERROR");
      assert.equal(body.error.message, "Request validation failed");
      assert.ok(Array.isArray(body.error.details.issues));
      assert.ok(body.error.details.issues.length > 0);
    }
  });
});

test("Express 5 query getter remains intact while validated values are stored separately", async () => {
  await withHttpApp(async (baseUrl) => {
    const { status, body } = await getJson(baseUrl, "/probe?page=2");
    assert.equal(status, 200);
    assert.deepEqual(body, { originalPage: "2", validatedPage: 2 });
  });
});

test("non-query body validation still assigns sanitized data", async () => {
  await withHttpApp(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/body`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "  Validated  " })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { body: { name: "Validated" } });
  });
});
