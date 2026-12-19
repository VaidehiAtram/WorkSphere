import assert from "node:assert/strict";
import { test } from "node:test";
import createDashboardService from "../src/services/dashboardService.js";

const ids = {
  admin: "100000000000000000000001",
  manager: "100000000000000000000002",
  employee: "100000000000000000000003",
  project: "600000000000000000000001",
  team: "300000000000000000000001"
};

const statusRows = [
  { _id: "todo", count: 2 },
  { _id: "in_progress", count: 3 },
  { _id: "in_review", count: 1 },
  { _id: "blocked", count: 1 },
  { _id: "done", count: 2 },
  { _id: "cancelled", count: 1 }
];

const taskResult = {
  statuses: statusRows,
  completion: [{ eligible: 9, completed: 2 }],
  overdueCount: [{ count: 1 }],
  overdue: [{
    _id: "700000000000000000000001",
    title: "Late task",
    status: "in_progress",
    projectId: ids.project,
    projectName: "Roadmap",
    dueDate: new Date("2026-01-01")
  }],
  upcoming: [],
  review: [{ _id: "700000000000000000000002", title: "Review me", status: "in_review", projectId: ids.project, projectName: "Roadmap" }],
  workload: [{ _id: ids.employee, name: "Employee", taskCount: 4 }],
  assigned: [{ _id: "700000000000000000000003", title: "My task", status: "todo", projectId: ids.project, projectName: "Roadmap" }]
};

const makeModel = (name, { count = 0, aggregate } = {}) => ({
  collection: { name },
  countDocuments: async () => count,
  aggregate: async (pipeline) => {
    if (aggregate) return aggregate(pipeline);
    return [];
  }
});

const pathContains = (pipeline, matcher) => JSON.stringify(pipeline).includes(matcher);

test("admin dashboard counts active records and excludes cancelled tasks from completion", async () => {
  const projectPipeline = [{ _id: "active", count: 3 }, { _id: "completed", count: 2 }];
  const service = createDashboardService({
    UserModel: makeModel("users", { count: 12 }),
    DepartmentModel: makeModel("departments", { count: 3 }),
    TeamModel: makeModel("teams", { count: 5 }),
    ProjectModel: makeModel("projects", { aggregate: async () => projectPipeline }),
    TaskModel: makeModel("tasks", { aggregate: async () => [{ ...taskResult, completion: [{ eligible: 9, completed: 2 }] }] })
  });

  const result = await service.get({ _id: ids.admin, role: "admin" });
  assert.deepEqual(result.metrics, {
    activeUsers: 12,
    activeDepartments: 3,
    activeTeams: 5,
    activeProjects: 5,
    activeTasks: 10,
    completionPercent: 22.2,
    overdueTasks: 1
  });
  assert.equal(result.taskStatusBreakdown.cancelled, 1);
  assert.equal(result.overdue[0].title, "Late task");
  assert.deepEqual(result.projectStatusBreakdown, { active: 3, completed: 2 });
});

test("manager dashboard scopes metrics and project progress to active assigned projects and teams", async () => {
  const pipelines = [];
  const service = createDashboardService({
    UserModel: makeModel("users"),
    DepartmentModel: makeModel("departments"),
    TeamModel: makeModel("teams"),
    ProjectModel: makeModel("projects", {
      aggregate: async (pipeline) => {
        pipelines.push(pipeline);
        return [{ total: [{ count: 1 }], projects: [{ _id: ids.project, name: "Roadmap", completionPercent: 50 }] }];
      }
    }),
    TaskModel: makeModel("tasks", {
      aggregate: async (pipeline) => {
        pipelines.push(pipeline);
        return [taskResult];
      }
    })
  });

  const result = await service.get({ _id: ids.manager, role: "manager" });
  assert.equal(result.metrics.activeProjects, 1);
  assert.equal(result.metrics.completionPercent, 22.2);
  assert.equal(result.projects[0].completionPercent, 50);
  assert.equal(result.reviewTasks[0].title, "Review me");
  assert.equal(result.workload[0].taskCount, 4);
  const taskPipeline = pipelines.find((pipeline) => pipeline.some((stage) => stage.$facet));
  const projectPipeline = pipelines.find((pipeline) => pipeline[0]?.$match?.managerId);
  const workloadFacet = taskPipeline.at(-1).$facet.workload;
  assert.deepEqual(workloadFacet[0].$match.status, { $nin: ["done", "cancelled"] });

  const managerProjectStage = JSON.stringify(taskPipeline[1].$lookup.pipeline);
  assert.match(managerProjectStage, /managerId/);
  assert.match(managerProjectStage, new RegExp(ids.manager));
  const teamLookupStage = taskPipeline.find((stage) => stage.$lookup?.from === "teams");
  assert.equal(teamLookupStage.$lookup.pipeline[0].$match.isActive, true);
  assert.ok(pathContains(projectPipeline, "isActive"));
});

test("employee dashboard scopes assigned tasks to active projects and active teams they belong to", async () => {
  let pipeline;
  const service = createDashboardService({
    UserModel: makeModel("users"),
    DepartmentModel: makeModel("departments"),
    TeamModel: makeModel("teams"),
    ProjectModel: makeModel("projects"),
    TaskModel: makeModel("tasks", {
      aggregate: async (value) => {
        pipeline = value;
        return [taskResult];
      }
    })
  });

  const result = await service.get({ _id: ids.employee, role: "employee" });
  assert.equal(result.metrics.pendingTasks, 2);
  assert.equal(result.metrics.inProgressTasks, 3);
  assert.equal(result.metrics.inReviewTasks, 1);
  assert.equal(result.metrics.completedTasks, 2);
  assert.equal(result.metrics.completionPercent, 22.2);
  assert.equal(result.myTasks[0].title, "My task");
  assert.equal(result.projects, undefined);

  assert.equal(pipeline[0].$match.assigneeId, ids.employee);
  const projectLookup = pipeline.find((stage) => stage.$lookup?.from === "projects");
  assert.equal(projectLookup.$lookup.pipeline[0].$match.isActive, true);
  const teamLookup = pipeline.find((stage) => stage.$lookup?.from === "teams");
  assert.equal(teamLookup.$lookup.pipeline[0].$match.isActive, true);
  assert.equal(teamLookup.$lookup.pipeline[0].$match.memberIds, ids.employee);
});

test("empty scoped dashboard returns zero completion and zero-filled task statuses", async () => {
  const service = createDashboardService({
    UserModel: makeModel("users"),
    DepartmentModel: makeModel("departments"),
    TeamModel: makeModel("teams"),
    ProjectModel: makeModel("projects"),
    TaskModel: makeModel("tasks", {
      aggregate: async () => [{ statuses: [], completion: [], overdueCount: [] }]
    })
  });

  const result = await service.get({ _id: ids.employee, role: "employee" });
  assert.equal(result.metrics.activeTasks, 0);
  assert.equal(result.metrics.completionPercent, 0);
  assert.equal(result.metrics.overdueTasks, 0);
  assert.deepEqual(result.taskStatusBreakdown, {
    todo: 0,
    in_progress: 0,
    in_review: 0,
    blocked: 0,
    done: 0,
    cancelled: 0
  });
  assert.deepEqual(result.overdue, []);
  assert.deepEqual(result.upcomingDeadlines, []);
});
