import assert from "node:assert/strict";
import { test } from "node:test";
import Task from "../src/models/Task.js";
import createTaskService from "../src/services/taskService.js";
import {
  createTaskSchema,
  taskListQuerySchema,
  taskStatusSchema,
  updateTaskSchema
} from "../src/validators/taskValidators.js";

const ids = {
  admin: "100000000000000000000001",
  manager: "100000000000000000000002",
  employee: "100000000000000000000003",
  otherEmployee: "100000000000000000000004",
  department: "200000000000000000000001",
  team: "300000000000000000000001",
  project: "600000000000000000000001",
  task: "700000000000000000000001"
};
const matches = (document, filter) => Object.entries(filter).every(([key, expected]) => {
  const actual = document[key];
  if (key === "$or") return expected.some((part) => matches(document, part));
  if (expected instanceof RegExp) return expected.test(String(actual ?? ""));
  if (expected && typeof expected === "object") {
    if ("$in" in expected) return expected.$in.some((value) => String(actual?._id ?? actual) === String(value));
    if ("$nin" in expected) return !expected.$nin.includes(actual);
    if ("$lt" in expected) return actual < expected.$lt;
    if ("$gte" in expected) return actual >= expected.$gte;
    if ("$ne" in expected) return String(actual) !== String(expected.$ne);
  }
  return String(actual?._id ?? actual) === String(expected?._id ?? expected);
});
class Query {
  constructor(value) { this.value = value; this.offset = 0; this.maximum = Infinity; }
  select() { return this; }
  session() { return this; }
  lean() { return this; }
  sort() { return this; }
  skip(value) { this.offset = value; return this; }
  limit(value) { this.maximum = value; return this; }
  distinct(field) { return Promise.resolve([...new Set((this.value ?? []).map((item) => item[field]))]); }
  then(resolve, reject) {
    const result = Array.isArray(this.value)
      ? this.value.slice(this.offset, this.offset + this.maximum)
      : this.value;
    return Promise.resolve(result).then(resolve, reject);
  }
}

const fixture = () => {
  const users = [
    { _id: ids.admin, name: "Admin", role: "admin", isActive: true },
    { _id: ids.manager, name: "Manager", role: "manager", isActive: true, departmentId: ids.department },
    { _id: ids.employee, name: "Employee", email: "employee@example.test", role: "employee", isActive: true, departmentId: ids.department },
    { _id: ids.otherEmployee, name: "Other", role: "employee", isActive: true, departmentId: ids.department }
  ];
  const team = {
    _id: ids.team, name: "Platform", departmentId: ids.department,
    managerId: ids.manager, memberIds: [ids.employee], isActive: true, taskVersion: 0
  };
  const project = {
    _id: ids.project, name: "Launch", departmentId: ids.department,
    teamId: ids.team, managerId: ids.manager, isActive: true, taskVersion: 0
  };
  const tasks = [];
  const sessionDb = { startSession: async () => ({
    withTransaction: async (operation) => operation({}), endSession: async () => {}
  }) };
  const makeModel = (records) => ({
    db: sessionDb,
    findById: (id) => new Query(records.find((item) => String(item._id) === String(id)) ?? null),
    findOne: (filter) => new Query(records.find((item) => matches(item, filter)) ?? null),
    find: (filter = {}) => new Query(records.filter((item) => matches(item, filter))),
    countDocuments: (filter = {}) => new Query(records.filter((item) => matches(item, filter)).length),
    updateOne: async (filter, update) => {
      const item = records.find((record) => matches(record, filter));
      if (item) for (const [key, amount] of Object.entries(update.$inc ?? {})) item[key] = (item[key] ?? 0) + amount;
      return { matchedCount: item ? 1 : 0 };
    }
  });
  const TaskModel = makeModel(tasks);
  TaskModel.create = async (documents) => {
    const task = {
      _id: ids.task, isActive: true, status: "todo", priority: "medium",
      blockedReason: "", ...documents[0],
      save: async () => task
    };
    tasks.push(task);
    return [task];
  };
  const ProjectModel = makeModel([project]);
  const TeamModel = makeModel([team]);
  const UserModel = makeModel(users);
  return {
    tasks, project, team,
    service: createTaskService({ TaskModel, ProjectModel, TeamModel, UserModel })
  };
};

test("Task model and validators enforce lifecycle, bounded filters and strict update fields", async () => {
  const task = new Task({
    title: "  Prepare release ",
    projectId: ids.project,
    assigneeId: ids.employee,
    createdBy: ids.manager
  });
  await task.validate();
  assert.equal(task.title, "Prepare release");
  assert.equal(task.status, "todo");
  assert.equal(task.priority, "medium");
  assert.equal(task.isActive, true);
  assert.ok(Task.schema.indexes().some(([keys]) => keys.assigneeId === 1 && keys.isActive === 1));
  assert.deepEqual(taskListQuerySchema.parse({ page: "2", limit: "50", overdue: "true" }), {
    page: 2, limit: 50, overdue: "true"
  });
  assert.equal(taskListQuerySchema.safeParse({ limit: "101" }).success, false);
  assert.equal(updateTaskSchema.safeParse({ status: "done" }).success, false);
  assert.equal(createTaskSchema.safeParse({
    title: "Task", projectId: ids.project, assigneeId: "bad"
  }).success, false);
  assert.equal(taskStatusSchema.safeParse({ status: "blocked" }).success, false);
});

test("Task service validates references, scopes roles and applies review transitions", async () => {
  const f = fixture();
  const created = await f.service.create(
    { _id: ids.manager, role: "manager" },
    { title: "Prepare release", projectId: ids.project, assigneeId: ids.employee },
    ids.manager
  );
  assert.equal(created.status, "todo");
  assert.equal(f.project.taskVersion, 1);
  assert.equal(f.team.taskVersion, 1);
  assert.equal(f.tasks.length, 1);
  assert.equal((await f.service.getById({ _id: ids.employee, role: "employee" }, created.id)).id, created.id);

  await assert.rejects(
    f.service.assign({ _id: ids.employee, role: "employee" }, created.id, ids.otherEmployee),
    (error) => error.status === 403
  );
  await assert.rejects(
    f.service.updateStatus({ _id: ids.employee, role: "employee" }, created.id, "done"),
    (error) => error.code === "INVALID_TASK_TRANSITION"
  );
  const started = await f.service.updateStatus(
    { _id: ids.employee, role: "employee" }, created.id, "in_progress"
  );
  assert.equal(started.status, "in_progress");
  await assert.rejects(
    f.service.updateStatus({ _id: ids.employee, role: "employee" }, created.id, "blocked"),
    (error) => error.code === "BLOCKED_REASON_REQUIRED"
  );
  await f.service.updateStatus(
    { _id: ids.employee, role: "employee" }, created.id, "blocked", "Waiting on access"
  );
  await f.service.updateStatus(
    { _id: ids.employee, role: "employee" }, created.id, "in_progress"
  );
  await f.service.updateStatus(
    { _id: ids.employee, role: "employee" }, created.id, "in_review"
  );
  await assert.rejects(
    f.service.updateStatus({ _id: ids.employee, role: "employee" }, created.id, "done"),
    (error) => error.code === "INVALID_TASK_TRANSITION"
  );
  const approved = await f.service.updateStatus(
    { _id: ids.manager, role: "manager" }, created.id, "done"
  );
  assert.equal(approved.status, "done");
  const listed = await f.service.list({ _id: ids.employee, role: "employee" }, { page: 1, limit: 25 });
  assert.equal(listed.tasks.length, 1);
});

test("Task service rejects ineligible assignees and hides tasks from unrelated managers", async () => {
  const f = fixture();
  await assert.rejects(
    f.service.create(
      { _id: ids.manager, role: "manager" },
      { title: "Invalid assignment", projectId: ids.project, assigneeId: ids.otherEmployee },
      ids.manager
    ),
    (error) => error.code === "INVALID_TASK_ASSIGNEE"
  );
  await assert.rejects(
    f.service.create(
      { _id: ids.otherEmployee, role: "manager" },
      { title: "Unauthorized", projectId: ids.project, assigneeId: ids.employee },
      ids.otherEmployee
    ),
    (error) => error.status === 404
  );
});
