import assert from "node:assert/strict";
import { test } from "node:test";
import Project from "../src/models/Project.js";
import createProjectService from "../src/services/projectService.js";
import {
  createProjectSchema,
  projectListQuerySchema,
  projectUpdateStatusSchema,
  updateProjectSchema,
  validateEffectiveProjectDates
} from "../src/validators/projectValidators.js";

const departmentId = "200000000000000000000001";
const teamId = "300000000000000000000001";
const managerId = "100000000000000000000001";

const ids = {
  department: departmentId,
  otherDepartment: "200000000000000000000002",
  team: teamId,
  otherTeam: "300000000000000000000002",
  admin: "100000000000000000000010",
  manager: managerId,
  otherManager: "100000000000000000000002",
  employee: "100000000000000000000003",
  project: "600000000000000000000001"
};

const matches = (document, filter) => Object.entries(filter).every(([key, expected]) => {
  if (key === "$or") return expected.some((part) => matches(document, part));
  const actual = document[key];
  if (expected instanceof RegExp) return expected.test(String(actual ?? ""));
  if (expected && typeof expected === "object" && "$in" in expected) {
    return expected.$in.some((value) =>
      Array.isArray(actual)
        ? actual.some((item) => String(item) === String(value))
        : String(actual) === String(value)
    );
  }
  if (expected && typeof expected === "object" && "$nin" in expected) {
    return !expected.$nin.includes(actual);
  }
  if (expected && typeof expected === "object" && "$ne" in expected) {
    return String(actual) !== String(expected.$ne);
  }
  if (Array.isArray(actual)) return actual.some((value) => String(value) === String(expected));
  return String(actual) === String(expected);
});

class FixtureQuery {
  constructor(value) {
    this.value = value;
    this.offset = 0;
    this.maximum = Infinity;
    this.transactionSession = null;
  }
  select() { return this; }
  session(value) { this.transactionSession = value; return this; }
  lean() { return this; }
  sort() { return this; }
  skip(value) { this.offset = value; return this; }
  limit(value) { this.maximum = value; return this; }
  distinct(field) {
    return Promise.resolve([...new Set((this.value ?? []).map((item) => String(item[field])))]);
  }
  then(resolve, reject) {
    const session = this.transactionSession;
    if (session && ++session.activeQueries > 1) {
      session.activeQueries -= 1;
      return Promise.reject(new Error("Concurrent operation on a transaction session")).then(resolve, reject);
    }
    const value = Array.isArray(this.value)
      ? this.value.slice(this.offset, this.offset + this.maximum)
      : this.value;
    return new Promise((complete) => setImmediate(() => complete(value)))
      .then(resolve, reject)
      .finally(() => {
        if (session) session.activeQueries -= 1;
      });
  }
}

const projectFixture = ({ includeTask = false } = {}) => {
  const departments = [
    { _id: ids.department, name: "Engineering", isActive: true, organizationVersion: 0 },
    { _id: ids.otherDepartment, name: "Research", isActive: true, organizationVersion: 0 }
  ];
  const teams = [
    { _id: ids.team, name: "Platform", departmentId: ids.department, managerId: ids.manager, memberIds: [ids.employee], isActive: true },
    { _id: ids.otherTeam, name: "Lab", departmentId: ids.otherDepartment, managerId: ids.otherManager, memberIds: [], isActive: true }
  ];
  const users = [
    { _id: ids.admin, name: "Admin", email: "admin@example.test", role: "admin", departmentId: null, isActive: true },
    { _id: ids.manager, name: "Manager", email: "manager@example.test", role: "manager", departmentId: ids.department, isActive: true },
    { _id: ids.otherManager, name: "Other Manager", email: "other@example.test", role: "manager", departmentId: ids.otherDepartment, isActive: true },
    { _id: ids.employee, name: "Employee", email: "employee@example.test", role: "employee", departmentId: ids.department, isActive: true }
  ];
  const projects = [];
  const tasks = includeTask
    ? [{
        _id: "700000000000000000000001",
        projectId: ids.project,
        status: "in_progress",
        isActive: true
      }]
    : [];
  const sessionDb = {
    startSession: async () => ({
      withTransaction: async (operation) => operation({ activeQueries: 0 }),
      endSession: async () => {}
    })
  };
  const makeModel = (records) => ({
    db: sessionDb,
    findById: (id) => new FixtureQuery(records.find((item) => String(item._id) === String(id)) ?? null),
    findOne: (query) => new FixtureQuery(records.find((item) => matches(item, query)) ?? null),
    find: (query) => new FixtureQuery(records.filter((item) => matches(item, query))),
    countDocuments: async (query) => records.filter((item) => matches(item, query)).length,
    updateMany: async (query, update) => {
      const selected = records.filter((item) => matches(item, query));
      for (const item of selected) {
        for (const [field, amount] of Object.entries(update.$inc ?? {})) {
          item[field] = (item[field] ?? 0) + amount;
        }
      }
      return { matchedCount: selected.length };
    }
  });
  const ProjectModel = makeModel(projects);
  const TaskModel = {
    countDocuments: (filter) => new FixtureQuery(tasks.filter((task) => matches(task, filter)).length)
  };
  ProjectModel.create = async (documents) => {
    const project = {
      _id: ids.project,
      isActive: true,
      status: "planned",
      priority: "medium",
      ...documents[0],
      save: async () => project
    };
    projects.push(project);
    return [project];
  };
  return {
    departments,
    teams,
    users,
    projects,
    service: createProjectService({
      ProjectModel,
      DepartmentModel: makeModel(departments),
      TeamModel: makeModel(teams),
      UserModel: makeModel(users),
      TaskModel
    })
  };
};

test("Project schema provides supported lifecycle defaults and reference indexes", async () => {
  const project = new Project({
    name: "  Platform migration ",
    departmentId,
    teamId,
    managerId,
    createdBy: managerId
  });
  await project.validate();

  assert.equal(project.name, "Platform migration");
  assert.equal(project.status, "planned");
  assert.equal(project.priority, "medium");
  assert.equal(project.isActive, true);
  const indexes = Project.schema.indexes();
  assert.ok(indexes.some(([keys]) => keys.departmentId === 1 && keys.isActive === 1));
  assert.ok(indexes.some(([keys]) => keys.teamId === 1 && keys.isActive === 1));
  assert.ok(indexes.some(([keys]) => keys.managerId === 1 && keys.isActive === 1));
});

test("Project validators coerce pagination, trim search and validate filters", () => {
  assert.deepEqual(projectListQuerySchema.parse({
    page: "2",
    limit: "50",
    search: "  migrate ",
    status: "on_hold",
    priority: "critical",
    departmentId,
    teamId,
    managerId,
    isActive: "archived"
  }), {
    page: 2,
    limit: 50,
    search: "migrate",
    status: "on_hold",
    priority: "critical",
    departmentId,
    teamId,
    managerId,
    isActive: "archived"
  });
  assert.deepEqual(projectListQuerySchema.parse({}), { page: 1, limit: 25 });
  assert.equal(projectListQuerySchema.safeParse({ limit: "101" }).success, false);
  assert.equal(projectListQuerySchema.safeParse({ status: "doing" }).success, false);
});

test("Project validators enforce date-only values and date ordering", () => {
  const valid = createProjectSchema.safeParse({
    name: "Release",
    departmentId,
    teamId,
    managerId,
    startDate: "2026-03-01",
    dueDate: "2026-03-15"
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.startDate.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(createProjectSchema.safeParse({
    name: "Release",
    departmentId,
    teamId,
    managerId,
    startDate: "2026-03-16",
    dueDate: "2026-03-15"
  }).success, false);
  assert.equal(createProjectSchema.safeParse({
    name: "Release",
    departmentId,
    teamId,
    managerId,
    dueDate: "2026-02-30"
  }).success, false);
  assert.equal(validateEffectiveProjectDates(
    { startDate: new Date("2026-04-01T00:00:00Z") },
    { startDate: null, dueDate: new Date("2026-03-31T00:00:00Z") }
  ), false);
  assert.equal(projectUpdateStatusSchema.safeParse({ status: "completed" }).success, true);
  assert.equal(updateProjectSchema.safeParse({ managerId: "not-an-id" }).success, false);
});

test("Project creation serializes reference reads within its transaction session", async () => {
  const fixture = projectFixture();
  const created = await fixture.service.create(
    { _id: ids.admin, role: "admin" },
    {
      name: "Transaction-safe project",
      departmentId: ids.department,
      teamId: ids.team,
      managerId: ids.manager
    },
    ids.admin
  );

  assert.equal(created.name, "Transaction-safe project");
  assert.equal(fixture.projects.length, 1);
});

test("Project service validates references, scopes access and soft-archives", async () => {
  const fixture = projectFixture();
  const createInput = {
    name: "Platform refresh",
    departmentId: ids.department,
    teamId: ids.team,
    managerId: ids.manager
  };
  const created = await fixture.service.create(
    { _id: ids.admin, role: "admin" },
    createInput,
    ids.admin
  );
  assert.equal(created.name, "Platform refresh");
  assert.equal(created.isActive, true);
  assert.equal(fixture.projects.length, 1);
  assert.equal(fixture.departments[0].organizationVersion, 1);
  assert.equal(fixture.teams[0].projectVersion, 1);

  const manager = { _id: ids.manager, role: "manager" };
  const managerList = await fixture.service.list(manager, { page: 1, limit: 25 });
  assert.equal(managerList.projects.length, 1);
  assert.equal(managerList.projects[0].manager.id, ids.manager);

  const employee = { _id: ids.employee, role: "employee" };
  const employeeRead = await fixture.service.getById(employee, created.id);
  assert.equal(employeeRead.id, created.id);
  await assert.rejects(
    fixture.service.update(employee, created.id, { name: "Unauthorized" }),
    (error) => error.status === 403 || error.status === 404
  );
  await assert.rejects(
    fixture.service.updateStatus(employee, created.id, "completed"),
    (error) => error.status === 403
  );
  await assert.rejects(
    fixture.service.update(manager, created.id, { teamId: ids.otherTeam }),
    (error) => error.status === 403
  );

  const updated = await fixture.service.update(
    { _id: ids.admin, role: "admin" },
    created.id,
    { name: "Platform refresh v2", priority: "high" }
  );
  assert.equal(updated.name, "Platform refresh v2");
  assert.equal(updated.priority, "high");
  const statusUpdated = await fixture.service.updateStatus(manager, created.id, "active");
  assert.equal(statusUpdated.status, "active");

  await assert.rejects(
    fixture.service.create(
      { _id: ids.admin, role: "admin" },
      { ...createInput, teamId: ids.otherTeam },
      ids.admin
    ),
    (error) => error.code === "INVALID_PROJECT_TEAM"
  );
  await assert.rejects(
    fixture.service.create(
      { _id: ids.admin, role: "admin" },
      { ...createInput, managerId: ids.otherManager },
      ids.admin
    ),
    (error) => error.code === "INVALID_PROJECT_MANAGER"
  );
  await assert.rejects(
    fixture.service.create(
      { _id: ids.manager, role: "manager" },
      { ...createInput, managerId: ids.otherManager },
      ids.manager
    ),
    (error) => error.code === "FORBIDDEN"
  );

  await fixture.service.archive(created.id);
  assert.equal(fixture.projects[0].isActive, false);
  assert.equal((await fixture.service.list(manager, { page: 1, limit: 25 })).projects.length, 0);
});

test("Project task summary is derived and active tasks block project archival", async () => {
  const fixture = projectFixture({ includeTask: true });
  const created = await fixture.service.create(
    { _id: ids.admin, role: "admin" },
    { name: "Platform launch", departmentId: ids.department, teamId: ids.team, managerId: ids.manager },
    ids.admin
  );
  assert.deepEqual(created.taskSummary, { count: 1, completed: 0, completionPercent: 0 });
  await assert.rejects(
    fixture.service.archive(created.id),
    (error) => error.code === "ACTIVE_TASKS_EXIST"
  );
});
