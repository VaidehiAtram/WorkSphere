import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import Department from "../src/models/Department.js";
import Team from "../src/models/Team.js";
import Project from "../src/models/Project.js";
import Task from "../src/models/Task.js";
import { getAuthConfig } from "../src/config/auth.js";
import { createAuthService } from "../src/services/authService.js";
import createDepartmentService from "../src/services/departmentService.js";
import createTeamService from "../src/services/teamService.js";
import createProjectService from "../src/services/projectService.js";
import createTaskService from "../src/services/taskService.js";
import createDashboardService from "../src/services/dashboardService.js";
import { createDepartmentSchema } from "../src/validators/departmentValidators.js";
import { createUserSchema } from "../src/validators/userValidators.js";
import { createTeamSchema } from "../src/validators/teamValidators.js";
import { createProjectSchema } from "../src/validators/projectValidators.js";
import { createTaskSchema } from "../src/validators/taskValidators.js";

const departmentDefinitions = [
  {
    name: "Software Engineering",
    description: "Product engineering, platform development, and release delivery.",
    manager: { name: "Maya Patel", email: "maya.patel@demo.worksphere.test" },
    team: "Product Engineering",
    members: [
      { name: "Alex Chen", email: "alex.chen@demo.worksphere.test" },
      { name: "Priya Nair", email: "priya.nair@demo.worksphere.test" },
      { name: "Ethan Brooks", email: "ethan.brooks@demo.worksphere.test" },
      { name: "Sofia Martinez", email: "sofia.martinez@demo.worksphere.test" }
    ]
  },
  {
    name: "AI & Data Science",
    description: "Applied machine learning, analytics, and responsible data products.",
    manager: { name: "Daniel Kim", email: "daniel.kim@demo.worksphere.test" },
    team: "Applied Intelligence",
    members: [
      { name: "Noah Williams", email: "noah.williams@demo.worksphere.test" },
      { name: "Aisha Rahman", email: "aisha.rahman@demo.worksphere.test" },
      { name: "Lucas Garcia", email: "lucas.garcia@demo.worksphere.test" },
      { name: "Mei Tan", email: "mei.tan@demo.worksphere.test" }
    ]
  },
  {
    name: "Quality Assurance",
    description: "Quality engineering, test automation, and release confidence.",
    manager: { name: "Olivia Johnson", email: "olivia.johnson@demo.worksphere.test" },
    team: "Quality Engineering",
    members: [
      { name: "Grace Lee", email: "grace.lee@demo.worksphere.test" },
      { name: "Mateo Rivera", email: "mateo.rivera@demo.worksphere.test" },
      { name: "Hannah Wright", email: "hannah.wright@demo.worksphere.test" },
      { name: "Arjun Shah", email: "arjun.shah@demo.worksphere.test" }
    ]
  },
  {
    name: "Cloud & DevOps",
    description: "Cloud infrastructure, reliability engineering, and delivery operations.",
    manager: { name: "Marcus Thompson", email: "marcus.thompson@demo.worksphere.test" },
    team: "Cloud Reliability",
    members: [
      { name: "Chloe Davis", email: "chloe.davis@demo.worksphere.test" },
      { name: "Ravi Kumar", email: "ravi.kumar@demo.worksphere.test" },
      { name: "Zoe Anderson", email: "zoe.anderson@demo.worksphere.test" },
      { name: "Omar Haddad", email: "omar.haddad@demo.worksphere.test" }
    ]
  }
];

const projectDefinitions = [
  {
    name: "WorkSphere Collaboration Portal",
    description: "Deliver a clear, accessible workspace for cross-functional project teams.",
    status: "active",
    priority: "high",
    tasks: [
      "Map the employee onboarding journey",
      "Build the project activity timeline",
      "Review keyboard navigation and focus states",
      "Resolve notification preference dependencies",
      "Publish the accessibility handoff checklist"
    ]
  },
  {
    name: "Release Automation Pipeline",
    description: "Standardize build, validation, and deployment workflows for product releases.",
    status: "active",
    priority: "critical",
    tasks: [
      "Document the current release approval flow",
      "Add automated changelog generation",
      "Review rollback steps with service owners",
      "Unblock the staging environment credential rotation",
      "Close out the first release readiness review"
    ]
  },
  {
    name: "Customer Demand Forecasting",
    description: "Build reliable demand forecasts with transparent model evaluation.",
    status: "active",
    priority: "high",
    tasks: [
      "Audit seasonal demand source data",
      "Prepare the training and validation split",
      "Review forecast error by customer segment",
      "Resolve missing historical promotion records",
      "Publish the model evaluation summary"
    ]
  },
  {
    name: "Support Knowledge Assistant",
    description: "Prototype a grounded assistant for finding approved support guidance.",
    status: "planned",
    priority: "medium",
    tasks: [
      "Inventory approved support knowledge sources",
      "Define retrieval quality evaluation cases",
      "Review answers against the escalation policy",
      "Confirm access to the sanitized ticket sample",
      "Summarize the pilot feedback themes"
    ]
  },
  {
    name: "Cross-Browser Validation Suite",
    description: "Expand browser and device coverage for high-traffic user journeys.",
    status: "active",
    priority: "high",
    tasks: [
      "List supported browser and device combinations",
      "Add smoke coverage for account settings",
      "Review date-picker behavior in Safari",
      "Resolve the shared test data reset dependency",
      "Record the baseline browser compatibility results"
    ]
  },
  {
    name: "Automated Regression Framework",
    description: "Improve the speed and reliability of the release regression suite.",
    status: "on_hold",
    priority: "medium",
    tasks: [
      "Group regression checks by user workflow",
      "Add stable selectors to project list tests",
      "Review flaky test retry thresholds",
      "Unblock access to the parallel test runner",
      "Publish the regression suite ownership guide"
    ]
  },
  {
    name: "Multi-Region Platform Migration",
    description: "Plan a resilient migration of application workloads across regions.",
    status: "active",
    priority: "critical",
    tasks: [
      "Map production service and data dependencies",
      "Draft the regional traffic cutover plan",
      "Review recovery objectives with stakeholders",
      "Resolve the replica capacity allocation request",
      "Document the migration rehearsal outcomes"
    ]
  },
  {
    name: "Observability and Cost Controls",
    description: "Improve service visibility while keeping cloud usage predictable.",
    status: "active",
    priority: "medium",
    tasks: [
      "Inventory high-cardinality telemetry labels",
      "Add latency alerts for core API routes",
      "Review monthly storage retention settings",
      "Resolve missing ownership tags on shared resources",
      "Share the service cost review with team leads"
    ]
  }
];

const taskStatuses = ["todo", "in_progress", "in_review", "blocked", "done"];
const taskPriorities = ["high", "medium", "critical", "high", "low"];
const credentialsHeader = ["Name", "Email", "Password", "Role", "Department", "Team"];
const credentialsPath = String.raw`C:\Users\vaide\AppData\Local\WorkSphere\demo-accounts.csv`;
const expectedCounts = { departments: 4, managers: 4, employees: 16, teams: 4, projects: 8, tasks: 40 };
const idString = (value) => String(value?._id ?? value);
const normalizeName = (value) => value.trim().toLocaleLowerCase("en");
const accountDefinitions = departmentDefinitions.flatMap((department) => [
  {
    ...department.manager,
    role: "manager",
    department: department.name,
    team: department.team
  },
  ...department.members.map((member) => ({
    ...member,
    role: "employee",
    department: department.name,
    team: department.team
  }))
]);

export const assertLocalDevelopmentDatabase = (env) => {
  if (env.NODE_ENV !== "development") {
    throw new Error("Demo seed is only allowed when NODE_ENV is development");
  }
  if (!env.MONGO_URI) {
    throw new Error("MONGO_URI must target the local worksphere development database");
  }

  let uri;
  try {
    uri = new URL(env.MONGO_URI);
  } catch {
    throw new Error("MONGO_URI must target the local worksphere development database");
  }
  const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const database = decodeURIComponent(uri.pathname.slice(1));
  if (
    !["mongodb:", "mongodb+srv:"].includes(uri.protocol) ||
    uri.protocol === "mongodb+srv:" ||
    !localHosts.has(uri.hostname.toLowerCase()) ||
    database !== "worksphere"
  ) {
    throw new Error("Demo seed is only allowed for local MongoDB database worksphere");
  }
};

const csvCell = (value) => `"${String(value).replaceAll('"', '""')}"`;

const writeCredentialsCsv = (credentials) => [
  credentialsHeader.join(","),
  ...accountDefinitions.map((account) => [
    account.name,
    account.email,
    credentials.get(account.email).password,
    account.role,
    account.department,
    account.team
  ].map(csvCell).join(","))
].join("\r\n") + "\r\n";

const parseCsvRow = (line) => {
  const cells = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted && character === '"' && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      cells.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("Demo credentials CSV contains an invalid quoted field");
  cells.push(value);
  return cells;
};

export const parseDemoCredentialsCsv = (contents, expectedAccounts = accountDefinitions) => {
  const lines = contents.trimEnd().split(/\r?\n/);
  if (lines.length !== expectedAccounts.length + 1 ||
    JSON.stringify(parseCsvRow(lines[0])) !== JSON.stringify(credentialsHeader)) {
    throw new Error("Demo credentials CSV does not match the expected account list");
  }

  const expectedByEmail = new Map(expectedAccounts.map((account) => [account.email, account]));
  const credentials = new Map();
  for (const line of lines.slice(1)) {
    const [name, email, password, role, department, team] = parseCsvRow(line);
    const expected = expectedByEmail.get(email);
    if (
      !expected ||
      credentials.has(email) ||
      name !== expected.name ||
      role !== expected.role ||
      department !== expected.department ||
      team !== expected.team ||
      !password ||
      new TextEncoder().encode(password).length < 12 ||
      new TextEncoder().encode(password).length > 72
    ) {
      throw new Error("Demo credentials CSV does not match the expected account list");
    }
    credentials.set(email, { ...expected, password });
  }
  if (credentials.size !== expectedAccounts.length) {
    throw new Error("Demo credentials CSV does not match the expected account list");
  }
  return credentials;
};

const loadOrCreateCredentials = async (existingUsers) => {
  let contents;
  try {
    contents = await readFile(credentialsPath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if (existingUsers.length) {
      throw new Error("Existing demo accounts cannot be verified because the credentials CSV is missing");
    }
    const credentials = new Map(accountDefinitions.map((account) => [
      account.email,
      { ...account, password: randomBytes(24).toString("base64url") }
    ]));
    await mkdir(dirname(credentialsPath), { recursive: true });
    try {
      await writeFile(credentialsPath, writeCredentialsCsv(credentials), {
        encoding: "utf8",
        flag: "wx",
        mode: 0o600
      });
      return credentials;
    } catch (writeError) {
      if (writeError.code !== "EEXIST") throw writeError;
      contents = await readFile(credentialsPath, "utf8");
    }
  }
  return parseDemoCredentialsCsv(contents);
};

const stableValue = (value) => {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stableValue).sort();
  if (typeof value === "object" && typeof value.toHexString === "function") {
    return value.toHexString();
  }
  return value;
};

export const assertRecordMatches = (existing, expected, fields, label) => {
  if (!existing || fields.some((field) =>
    JSON.stringify(stableValue(existing[field])) !== JSON.stringify(stableValue(expected[field]))
  )) {
    throw new Error(`Existing ${label} conflicts with the expected demo record`);
  }
};

const requireUniqueMatch = (records, label) => {
  if (records.length > 1) throw new Error(`Multiple existing records match demo ${label}`);
  return records[0] ?? null;
};

const makeDeadline = (daysFromToday) => {
  const dueDate = new Date();
  dueDate.setUTCHours(0, 0, 0, 0);
  dueDate.setUTCDate(dueDate.getUTCDate() + daysFromToday);
  return dueDate;
};

const canonicalDocument = (document) => JSON.stringify(document.toObject());

const collectionCounts = async () => {
  const [users, departments, teams, projects, tasks] = await Promise.all([
    User.countDocuments({}),
    Department.countDocuments({}),
    Team.countDocuments({}),
    Project.countDocuments({}),
    Task.countDocuments({})
  ]);
  return { users, departments, teams, projects, tasks };
};

const validateCredentialsForExistingAccounts = async (existingUsers, credentials, authService) => {
  const usersByEmail = new Map(existingUsers.map((user) => [user.email, user]));
  for (const account of accountDefinitions) {
    const user = usersByEmail.get(account.email);
    if (!user) continue;
    if (user.name !== account.name || user.role !== account.role || !user.isActive) {
      throw new Error("An existing demo account conflicts with the credentials CSV");
    }
    try {
      await authService.login({ email: account.email, password: credentials.get(account.email).password });
    } catch {
      throw new Error("An existing demo account cannot be matched to the credentials CSV");
    }
  }
};

const seedDemo = async () => {
  assertLocalDevelopmentDatabase(process.env);
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const authConfig = getAuthConfig(process.env);
    const authService = createAuthService(User, authConfig, Department);
    const admin = await User.findOne({ role: "admin", isActive: true })
      .select("+passwordHash +organizationVersion");
    if (!admin) throw new Error("An active existing admin account is required to seed demo data");

    const initialCounts = await collectionCounts();
    const initialAdmin = canonicalDocument(admin);
    const departments = new Map();
    for (const definition of departmentDefinitions) {
      const matches = await Department.find({
        normalizedName: normalizeName(definition.name)
      }).select("+organizationVersion");
      const existing = requireUniqueMatch(matches, `department "${definition.name}"`);
      if (existing) {
        assertRecordMatches(existing, {
          name: definition.name,
          description: definition.description,
          isActive: true
        }, ["name", "description", "isActive"], `department "${definition.name}"`);
        departments.set(definition.name, { document: existing, created: false });
      }
    }

    const existingUsers = await User.find({
      email: { $in: accountDefinitions.map((account) => account.email) }
    }).select("+passwordHash +organizationVersion");
    const credentials = await loadOrCreateCredentials(existingUsers);
    await validateCredentialsForExistingAccounts(existingUsers, credentials, authService);

    const totals = {
      departments: { created: 0, reused: 0 },
      managers: { created: 0, reused: 0 },
      employees: { created: 0, reused: 0 },
      teams: { created: 0, reused: 0 },
      projects: { created: 0, reused: 0 },
      tasks: { created: 0, reused: 0 }
    };

    const departmentService = createDepartmentService({
      DepartmentModel: Department,
      TeamModel: Team,
      ProjectModel: Project
    });
    for (const definition of departmentDefinitions) {
      let department = departments.get(definition.name);
      if (!department) {
        const input = createDepartmentSchema.parse({
          name: definition.name,
          description: definition.description
        });
        const created = await departmentService.create(input, admin._id);
        department = {
          document: await Department.findById(created.id).select("+organizationVersion"),
          created: true
        };
        departments.set(definition.name, department);
      }
      totals.departments[department.created ? "created" : "reused"] += 1;
    }

    const usersByEmail = new Map(existingUsers.map((user) => [user.email, user]));
    for (const account of accountDefinitions) {
      const department = departments.get(account.department).document;
      let user = usersByEmail.get(account.email);
      if (user) {
        assertRecordMatches(user, {
          name: account.name,
          role: account.role,
          departmentId: department._id,
          isActive: true
        }, ["name", "role", "departmentId", "isActive"], `account "${account.email}"`);
      } else {
        const input = createUserSchema.parse({
          name: account.name,
          email: account.email,
          password: credentials.get(account.email).password,
          role: account.role,
          departmentId: idString(department._id)
        });
        await authService.createUser(input, admin._id);
        user = await User.findOne({ email: account.email }).select("+organizationVersion");
        usersByEmail.set(account.email, user);
      }
      const type = account.role === "manager" ? "managers" : "employees";
      totals[type][user === existingUsers.find((existing) => existing.email === account.email) ? "reused" : "created"] += 1;
    }

    const teamsByDepartment = new Map();
    const teamService = createTeamService({
      TeamModel: Team,
      DepartmentModel: Department,
      UserModel: User,
      ProjectModel: Project,
      TaskModel: Task
    });
    for (const definition of departmentDefinitions) {
      const department = departments.get(definition.name).document;
      const manager = usersByEmail.get(definition.manager.email);
      const members = definition.members.map((member) => usersByEmail.get(member.email));
      const matches = await Team.find({
        departmentId: department._id,
        normalizedName: normalizeName(definition.team)
      });
      let team = requireUniqueMatch(matches, `team "${definition.team}"`);
      let created = false;
      if (team) {
        assertRecordMatches(team, {
          name: definition.team,
          description: `Team responsible for ${definition.name.toLowerCase()} delivery.`,
          departmentId: department._id,
          managerId: manager._id,
          memberIds: members.map((member) => member._id),
          isActive: true
        }, ["name", "description", "departmentId", "managerId", "memberIds", "isActive"], `team "${definition.team}"`);
      } else {
        const input = createTeamSchema.parse({
          name: definition.team,
          description: `Team responsible for ${definition.name.toLowerCase()} delivery.`,
          departmentId: idString(department._id),
          managerId: idString(manager._id),
          memberIds: members.map((member) => idString(member._id))
        });
        const result = await teamService.create(input, admin._id);
        team = await Team.findById(result.id);
        created = true;
      }
      totals.teams[created ? "created" : "reused"] += 1;
      teamsByDepartment.set(definition.name, { document: team, manager, members });
    }

    const projectService = createProjectService({
      ProjectModel: Project,
      DepartmentModel: Department,
      TeamModel: Team,
      UserModel: User,
      TaskModel: Task
    });
    const projectRecords = [];
    for (const [index, definition] of projectDefinitions.entries()) {
      const departmentDefinition = departmentDefinitions[Math.floor(index / 2)];
      const department = departments.get(departmentDefinition.name).document;
      const { document: team, manager } = teamsByDepartment.get(departmentDefinition.name);
      const startDate = makeDeadline(-30);
      const dueDate = makeDeadline(60 + index);
      const matches = await Project.find({
        name: definition.name,
        departmentId: department._id
      });
      let project = requireUniqueMatch(matches, `project "${definition.name}"`);
      let created = false;
      if (project) {
        assertRecordMatches(project, {
          name: definition.name,
          description: definition.description,
          departmentId: department._id,
          teamId: team._id,
          managerId: manager._id,
          createdBy: admin._id,
          status: definition.status,
          priority: definition.priority,
          isActive: true
        }, [
          "name", "description", "departmentId", "teamId", "managerId",
          "createdBy", "status", "priority", "isActive"
        ], `project "${definition.name}"`);
      } else {
        const input = createProjectSchema.parse({
          name: definition.name,
          description: definition.description,
          departmentId: idString(department._id),
          teamId: idString(team._id),
          managerId: idString(manager._id),
          status: definition.status,
          priority: definition.priority,
          startDate: startDate.toISOString().slice(0, 10),
          dueDate: dueDate.toISOString().slice(0, 10)
        });
        const result = await projectService.create({ role: "admin", _id: admin._id }, input, admin._id);
        project = await Project.findById(result.id);
        created = true;
      }
      totals.projects[created ? "created" : "reused"] += 1;
      projectRecords.push({ document: project, definition, departmentDefinition, index });
    }

    const taskService = createTaskService({ TaskModel: Task, ProjectModel: Project, TeamModel: Team, UserModel: User });
    for (const { document: project, definition, departmentDefinition, index: projectIndex } of projectRecords) {
      const { members, manager } = teamsByDepartment.get(departmentDefinition.name);
      for (const [taskIndex, title] of definition.tasks.entries()) {
        const assignee = members[(projectIndex + taskIndex) % members.length];
        const status = taskStatuses[taskIndex];
        const blockedReason = status === "blocked"
          ? "Waiting for the shared environment dependency to be provisioned and verified."
          : "";
        const daysUntilDue = [-4, -2, 3, 5, -8][taskIndex] + Math.floor(projectIndex / 2);
        const description = `Complete ${title.toLowerCase()} for ${definition.name}. Confirm the change with the relevant team and record the outcome for the next project review.`;
        const matches = await Task.find({ projectId: project._id, title });
        let task = requireUniqueMatch(matches, `task "${title}"`);
        let created = false;
        if (task) {
          assertRecordMatches(task, {
            title,
            description,
            projectId: project._id,
            assigneeId: assignee._id,
            createdBy: manager._id,
            status,
            priority: taskPriorities[taskIndex],
            blockedReason,
            isActive: true
          }, [
            "title", "description", "projectId", "assigneeId", "createdBy",
            "status", "priority", "blockedReason", "isActive"
          ], `task "${title}"`);
        } else {
          const input = createTaskSchema.parse({
            title,
            description,
            projectId: idString(project._id),
            assigneeId: idString(assignee._id),
            priority: taskPriorities[taskIndex],
            dueDate: makeDeadline(daysUntilDue).toISOString().slice(0, 10)
          });
          const requester = { role: "manager", _id: manager._id };
          const result = await taskService.create(requester, input, manager._id);
          task = await Task.findById(result.id);
          if (status !== "todo") {
            await taskService.updateStatus(
              { role: "admin", _id: admin._id },
              task._id,
              status,
              blockedReason
            );
            task = await Task.findById(task._id);
          }
          created = true;
        }
        totals.tasks[created ? "created" : "reused"] += 1;
      }
    }

    const expectedUsers = new Map(accountDefinitions.map((account) => [account.email, usersByEmail.get(account.email)]));
    const demoProjectIds = projectRecords.map(({ document }) => document._id);
    const persistedTasks = await Task.find({ projectId: { $in: demoProjectIds }, isActive: true });
    assert.equal(persistedTasks.length, expectedCounts.tasks, "Expected 40 persisted demo tasks");
    for (const task of persistedTasks) {
      const project = projectRecords.find(({ document }) => idString(document._id) === idString(task.projectId));
      assert.ok(project, "Every demo task must reference a seeded project");
      const department = project.departmentDefinition;
      const { members } = teamsByDepartment.get(department.name);
      assert.ok(
        members.some((member) => idString(member._id) === idString(task.assigneeId)),
        "Every demo task assignee must belong to its project's team"
      );
    }
    assert.equal(await Department.countDocuments({
      normalizedName: { $in: departmentDefinitions.map(({ name }) => normalizeName(name)) },
      isActive: true
    }), expectedCounts.departments);
    assert.equal(await User.countDocuments({
      email: { $in: accountDefinitions.map(({ email }) => email) },
      isActive: true
    }), expectedCounts.managers + expectedCounts.employees);
    assert.equal(await Team.countDocuments({
      _id: { $in: [...teamsByDepartment.values()].map(({ document }) => document._id) },
      isActive: true
    }), expectedCounts.teams);
    assert.equal(await Project.countDocuments({ _id: { $in: demoProjectIds }, isActive: true }), expectedCounts.projects);

    const demoManager = accountDefinitions.find((account) => account.role === "manager");
    const demoEmployee = accountDefinitions.find((account) => account.role === "employee");
    for (const account of [demoManager, demoEmployee]) {
      const login = await authService.login({
        email: account.email,
        password: credentials.get(account.email).password
      });
      assert.equal(login.user.role, account.role);
    }

    const dashboardService = createDashboardService({
      UserModel: User,
      DepartmentModel: Department,
      TeamModel: Team,
      ProjectModel: Project,
      TaskModel: Task
    });
    const [adminDashboard, managerDashboard, employeeDashboard] = await Promise.all([
      dashboardService.get({ role: "admin", _id: admin._id }),
      dashboardService.get({ role: "manager", _id: expectedUsers.get(demoManager.email)._id }),
      dashboardService.get({ role: "employee", _id: expectedUsers.get(demoEmployee.email)._id })
    ]);
    assert.ok(adminDashboard.metrics.activeDepartments >= expectedCounts.departments);
    assert.ok(adminDashboard.metrics.activeProjects >= expectedCounts.projects);
    assert.ok(adminDashboard.metrics.activeTasks >= expectedCounts.tasks);
    assert.ok(managerDashboard.metrics.activeTasks >= 10);
    assert.ok(managerDashboard.metrics.completedTasks > 0);
    assert.ok(managerDashboard.metrics.overdueTasks > 0);
    assert.ok(managerDashboard.reviewTasks.length > 0);
    assert.ok(employeeDashboard.metrics.activeTasks > 0);
    assert.ok(employeeDashboard.metrics.completedTasks > 0);
    assert.ok(employeeDashboard.metrics.overdueTasks > 0);
    assert.ok(employeeDashboard.upcomingDeadlines.length > 0);

    const finalCounts = await collectionCounts();
    for (const collection of Object.keys(initialCounts)) {
      const expectedAdded = collection === "users"
        ? totals.managers.created + totals.employees.created
        : totals[collection]?.created ?? 0;
      assert.equal(
        finalCounts[collection],
        initialCounts[collection] + expectedAdded,
        `Unexpected ${collection} collection count change`
      );
    }
    const finalAdmin = await User.findById(admin._id).select("+passwordHash +organizationVersion");
    assert.equal(canonicalDocument(finalAdmin), initialAdmin, "The existing admin account must remain unchanged");

    console.log("Demo seed complete. Records created/reused:");
    for (const [kind, counts] of Object.entries(totals)) {
      console.log(`  ${kind}: ${counts.created} created, ${counts.reused} reused`);
    }
    console.log("Persisted demo totals: 4 departments, 4 managers, 16 employees, 4 teams, 8 projects, 40 tasks.");
    console.log("Relationships, role dashboards, sample manager/employee authentication, and existing admin: verified.");
    console.log(`Credentials CSV: ${credentialsPath}`);
  } finally {
    await mongoose.disconnect();
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedDemo().catch((error) => {
    console.error(`Demo seed failed: ${error.message}`);
    process.exitCode = 1;
  });
}
