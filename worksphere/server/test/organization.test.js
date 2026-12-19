import assert from "node:assert/strict";
import { test } from "node:test";
import Department from "../src/models/Department.js";
import Team from "../src/models/Team.js";
import User from "../src/models/User.js";
import createUserService from "../src/services/userService.js";
import createDepartmentService from "../src/services/departmentService.js";
import createTeamService from "../src/services/teamService.js";
import {
  createDepartmentSchema,
  updateDepartmentSchema
} from "../src/validators/departmentValidators.js";
import {
  createTeamSchema,
  updateTeamSchema
} from "../src/validators/teamValidators.js";
import {
  adminUserUpdateSchema,
  userDirectoryQuerySchema
} from "../src/validators/userValidators.js";

const ids = {
  admin: "100000000000000000000001",
  manager: "100000000000000000000002",
  employee: "100000000000000000000003",
  peer: "100000000000000000000004",
  outsider: "100000000000000000000005",
  department: "200000000000000000000001",
  otherDepartment: "200000000000000000000002",
  team: "300000000000000000000001"
};

const matches = (document, filter) =>
  Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") return expected.some((part) => matches(document, part));
    const actual = document[key];
    if (expected instanceof RegExp) return expected.test(String(actual ?? ""));
    if (Array.isArray(actual) && !(expected && typeof expected === "object")) {
      return actual.some((item) => String(item) === String(expected));
    }
    if (expected && typeof expected === "object") {
      if ("$in" in expected) {
        return expected.$in.some((value) =>
          Array.isArray(actual)
            ? actual.some((item) => String(item) === String(value))
            : String(actual) === String(value)
        );
      }
      if ("$nin" in expected) return !expected.$nin.includes(actual);
      if ("$ne" in expected) return String(actual) !== String(expected.$ne);
    }
    return String(actual) === String(expected);
  });

class FakeQuery {
  constructor(value) {
    this.value = value;
    this.offset = 0;
    this.maximum = Infinity;
  }

  select() { return this; }
  sort() { return this; }
  skip(value) { this.offset = value; return this; }
  limit(value) { this.maximum = value; return this; }
  lean() { return this; }
  session() { return this; }
  distinct(field) {
    return Promise.resolve([...new Set((this.value ?? []).map((item) => item[field]))]);
  }

  then(resolve, reject) {
    const value = Array.isArray(this.value)
      ? this.value.slice(this.offset, this.offset + this.maximum)
      : this.value;
    return Promise.resolve(value).then(resolve, reject);
  }
}

const createUserServiceFixture = ({
  includeTransaction = true,
  singleAdmin = false,
  includeActiveProject = false,
  includeActiveTask = false
} = {}) => {
  const users = [
    { _id: ids.admin, name: "Admin One", email: "admin@example.test", role: "admin", isActive: true },
    { _id: ids.manager, name: "Team Manager", email: "manager@example.test", role: "manager", isActive: true, departmentId: ids.department },
    { _id: ids.employee, name: "Team Employee", email: "employee@example.test", role: "employee", isActive: true, departmentId: ids.department },
    { _id: ids.peer, name: "Peer Employee", email: "peer@example.test", role: "employee", isActive: true, departmentId: ids.department },
    { _id: ids.outsider, name: "Outside Employee", email: "outside@example.test", role: "employee", isActive: true, departmentId: ids.otherDepartment }
  ];
  if (singleAdmin) users.splice(1);
  const teams = [{
    _id: ids.team,
    name: "Platform",
    departmentId: ids.department,
    managerId: ids.manager,
    memberIds: [ids.employee, ids.peer],
    isActive: true
  }];
  const departments = [
    { _id: ids.department, name: "Engineering", isActive: true },
    { _id: ids.otherDepartment, name: "Sales", isActive: true }
  ];
  const projects = includeActiveProject
    ? [{
        _id: "600000000000000000000001",
        name: "Platform launch",
        departmentId: ids.department,
        teamId: ids.team,
        managerId: ids.manager,
        isActive: true
      }]
    : [];
  const tasks = includeActiveTask
    ? [{
        _id: "700000000000000000000001",
        title: "Platform release",
        projectId: "600000000000000000000001",
        assigneeId: ids.employee,
        status: "in_progress",
        isActive: true
      }]
    : [];
  const sessionDb = includeTransaction
    ? { startSession: async () => ({
        withTransaction: async (operation) => operation(),
        endSession: async () => {}
      }) }
    : {};
  const attachSave = (document) => {
    document.save = async () => document;
    return document;
  };
  for (const user of users) {
    attachSave(user);
  }
  for (const team of teams) attachSave(team);
  for (const department of departments) attachSave(department);
  const UserModel = {
    db: sessionDb,
    find(filter) {
      return new FakeQuery(users.filter((user) => matches(user, filter)));
    },
    findById(id) {
      return new FakeQuery(users.find((user) => user._id === String(id)) ?? null);
    },
    countDocuments(filter) {
      return new FakeQuery(users.filter((user) => matches(user, filter)).length);
    },
    updateOne(filter, update) {
      const user = users.find((item) => matches(item, filter));
      if (user && update.$inc) {
        for (const [field, value] of Object.entries(update.$inc)) {
          user[field] = (user[field] ?? 0) + value;
        }
      }
      return Promise.resolve({ matchedCount: user ? 1 : 0, modifiedCount: user ? 1 : 0 });
    },
    updateMany(filter, update) {
      const matchesUsers = users.filter((item) => matches(item, filter));
      for (const user of matchesUsers) {
        if (update.$inc) {
          for (const [field, value] of Object.entries(update.$inc)) {
            user[field] = (user[field] ?? 0) + value;
          }
        }
      }
      return Promise.resolve({
        matchedCount: matchesUsers.length,
        modifiedCount: matchesUsers.length
      });
    }
  };
  const TeamModel = {
    db: sessionDb,
    find(filter) {
      return new FakeQuery(teams.filter((team) => matches(team, filter)));
    },
    findById(id) {
      return new FakeQuery(teams.find((team) => team._id === String(id)) ?? null);
    },
    countDocuments(filter) {
      return new FakeQuery(teams.filter((team) => matches(team, filter)).length);
    },
    async create(documents) {
      const team = attachSave({
        _id: "300000000000000000000002",
        isActive: true,
        memberIds: [],
        ...documents[0]
      });
      teams.push(team);
      return [team];
    }
  };
  const DepartmentModel = {
    db: sessionDb,
    find(filter) {
      return new FakeQuery(departments.filter((department) => matches(department, filter)));
    },
    countDocuments(filter) {
      return new FakeQuery(departments.filter((department) => matches(department, filter)).length);
    },
    findById(id) {
      return new FakeQuery(departments.find((department) => department._id === String(id)) ?? null);
    },
    updateOne(filter, update) {
      const department = departments.find((item) => matches(item, filter));
      if (department && update.$inc) {
        for (const [field, value] of Object.entries(update.$inc)) {
          department[field] = (department[field] ?? 0) + value;
        }
      }
      return Promise.resolve({
        matchedCount: department ? 1 : 0,
        modifiedCount: department ? 1 : 0
      });
    }
  };
  const ProjectModel = {
    find(filter) {
      return new FakeQuery(projects.filter((project) => matches(project, filter)));
    }
  };
  const TaskModel = {
    find(filter) {
      return new FakeQuery(tasks.filter((task) => matches(task, filter)));
    },
    countDocuments(filter) {
      return new FakeQuery(tasks.filter((task) => matches(task, filter)).length);
    }
  };
  return {
    users,
    teams,
    departments,
    UserModel,
    TeamModel,
    DepartmentModel,
    ProjectModel,
    TaskModel,
    service: createUserService({ UserModel, TeamModel, DepartmentModel, ProjectModel, TaskModel })
  };
};

test("Department stores a normalized unique name and defaults to active", async () => {
  const department = new Department({
    name: "  Customer Success ",
    createdBy: new User()._id
  });

  await department.validate();

  assert.equal(department.name, "Customer Success");
  assert.equal(department.normalizedName, "customer success");
  assert.equal(department.isActive, true);
  assert.ok(
    Department.schema
      .indexes()
      .some(([keys, options]) => keys.normalizedName === 1 && options.unique)
  );
});

test("Team normalizes names and indexes active membership lookups", async () => {
  const departmentId = new User()._id;
  const managerId = new User()._id;
  const memberId = new User()._id;
  const team = new Team({
    name: "  Platform ",
    departmentId,
    managerId,
    memberIds: [memberId],
    createdBy: new User()._id
  });

  await team.validate();

  assert.equal(team.normalizedName, "platform");
  assert.deepEqual(team.memberIds.map(String), [String(memberId)]);
  assert.equal(team.isActive, true);
  const indexes = Team.schema.indexes();
  assert.ok(
    indexes.some(
      ([keys, options]) =>
        keys.departmentId === 1 &&
        keys.normalizedName === 1 &&
        options.unique &&
        options.partialFilterExpression?.isActive === true
    )
  );
  assert.ok(indexes.some(([keys]) => keys.managerId === 1 && keys.isActive === 1));
  assert.ok(indexes.some(([keys]) => keys.memberIds === 1 && keys.isActive === 1));
});

test("User department affiliation is optional and indexed with role and status", () => {
  const user = new User({
    name: "Test Employee",
    email: "employee@example.test",
    passwordHash: "hashed",
    role: "employee"
  });

  assert.equal(user.departmentId, null);
  assert.ok(
    User.schema.indexes().some(
      ([keys]) =>
        keys.departmentId === 1 && keys.role === 1 && keys.isActive === 1
    )
  );
});

test("user directory pagination, search, and team scoping return only safe fields", async () => {
  const { service } = createUserServiceFixture();
  const result = await service.list(
    { _id: ids.manager, role: "manager" },
    { page: 1, limit: 1, role: "employee", search: "Team" }
  );

  assert.equal(result.pagination.total, 1);
  assert.equal(result.pagination.totalPages, 1);
  assert.equal(result.users[0].id, ids.employee);
  assert.deepEqual(result.users[0].teams.map((team) => team.name), ["Platform"]);
  assert.equal("passwordHash" in result.users[0], false);
  assert.equal("email" in result.users[0], true);
});

test("user details remain scoped to members of the requester's active teams", async () => {
  const { service } = createUserServiceFixture();

  await assert.rejects(
    service.getById({ _id: ids.manager, role: "manager" }, ids.outsider),
    (error) => error.status === 404
  );
  assert.equal(
    (await service.getById({ _id: ids.manager, role: "manager" }, ids.employee)).id,
    ids.employee
  );
});

test("role changes, department transfers, and deactivation reject active team conflicts", async () => {
  const { service, teams } = createUserServiceFixture();
  const admin = { _id: ids.admin, role: "admin" };

  await assert.rejects(
    service.updateByAdmin(ids.employee, { role: "manager" }),
    (error) => error.status === 409 && /membership in team/.test(error.message)
  );
  await assert.rejects(
    service.updateByAdmin(ids.employee, { departmentId: ids.otherDepartment }),
    (error) => error.status === 409 && /department assignment/.test(error.message)
  );
  await assert.rejects(
    service.setStatus(admin, ids.employee, false),
    (error) => error.status === 409 && /active team assignments/.test(error.message)
  );

  teams[0].memberIds = [ids.peer];
  const updated = await service.updateByAdmin(ids.employee, {
    role: "manager",
    departmentId: ids.otherDepartment
  });
  assert.equal(updated.role, "manager");
  assert.equal(updated.department.id, ids.otherDepartment);
});

test("last active administrator and self-deactivation safeguards are enforced", async () => {
  const { service } = createUserServiceFixture({ singleAdmin: true });

  await assert.rejects(
    service.updateByAdmin(ids.admin, { role: "manager" }),
    (error) => error.status === 409 && error.code === "LAST_ACTIVE_ADMIN"
  );
  await assert.rejects(
    service.setStatus({ _id: ids.manager, role: "manager" }, ids.manager, false),
    (error) => error.status === 409 && error.code === "SELF_DEACTIVATION"
  );
});

test("assignment-sensitive user updates fail closed without transaction support", async () => {
  const { service } = createUserServiceFixture({ includeTransaction: false });

  await assert.rejects(
    service.updateByAdmin(ids.employee, { role: "manager" }),
    (error) => error.status === 503 && error.code === "TRANSACTION_REQUIRED"
  );
});

test("user validators bound pagination and reject mass-assignment fields", () => {
  assert.equal(userDirectoryQuerySchema.safeParse({ limit: "100" }).success, true);
  assert.equal(userDirectoryQuerySchema.safeParse({ limit: "101" }).success, false);
  assert.equal(
    adminUserUpdateSchema.safeParse({ role: "admin", isActive: false }).success,
    false
  );
  assert.equal(
    adminUserUpdateSchema.safeParse({ name: "Updated Name" }).success,
    true
  );
});

test("department archiving rejects active teams and succeeds after they are archived", async () => {
  const fixture = createUserServiceFixture();
  const service = createDepartmentService({
    DepartmentModel: fixture.DepartmentModel,
    TeamModel: fixture.TeamModel
  });
  const scoped = await service.list(
    { _id: ids.manager, role: "manager" },
    { page: 1, limit: 25 }
  );
  assert.deepEqual(scoped.departments.map((department) => department.name), ["Engineering"]);

  await assert.rejects(
    service.archive(ids.department),
    (error) => error.status === 409 && error.code === "ACTIVE_TEAMS_EXIST"
  );
  fixture.teams[0].isActive = false;
  const archived = await service.archive(ids.department);
  assert.equal(archived.isActive, false);
});

test("active project references block manager, team, and department invalidation", async () => {
  const userFixture = createUserServiceFixture({ includeActiveProject: true });
  userFixture.teams[0].isActive = false;
  await assert.rejects(
    userFixture.service.setStatus({ _id: ids.admin, role: "admin" }, ids.manager, false),
    (error) => error.status === 409 && /project manager assignment/.test(error.message)
  );

  const departmentFixture = createUserServiceFixture({ includeActiveProject: true });
  const departmentService = createDepartmentService({
    DepartmentModel: departmentFixture.DepartmentModel,
    TeamModel: departmentFixture.TeamModel,
    ProjectModel: departmentFixture.ProjectModel
  });

  test("outstanding task assignments block employee deactivation and team removal", async () => {
    const userFixture = createUserServiceFixture({ includeActiveTask: true });
    userFixture.teams[0].memberIds = [];
    await assert.rejects(
      userFixture.service.setStatus({ _id: ids.admin, role: "admin" }, ids.employee, false),
      (error) => error.status === 409 && /active task assignment/.test(error.message)
    );

    const teamFixture = createUserServiceFixture({ includeActiveTask: true });
    const projectModel = {
      find(filter) {
        return new FakeQuery([{
          _id: "600000000000000000000001",
          teamId: ids.team,
          isActive: true
        }].filter((project) => matches(project, filter)));
      }
    };
    const teamService = createTeamService({
      TeamModel: teamFixture.TeamModel,
      DepartmentModel: teamFixture.DepartmentModel,
      UserModel: teamFixture.UserModel,
      ProjectModel: projectModel,
      TaskModel: teamFixture.TaskModel
    });
    await assert.rejects(
      teamService.removeMember(ids.team, ids.employee),
      (error) => error.status === 409 && error.code === "ACTIVE_TASK_ASSIGNMENTS_EXIST"
    );
  });
  await assert.rejects(
    departmentService.archive(ids.department),
    (error) => error.status === 409 && error.code === "ACTIVE_PROJECTS_EXIST"
  );

  const teamFixture = createUserServiceFixture({ includeActiveProject: true });
  const teamService = createTeamService({
    TeamModel: teamFixture.TeamModel,
    DepartmentModel: teamFixture.DepartmentModel,
    UserModel: teamFixture.UserModel,
    ProjectModel: teamFixture.ProjectModel
  });
  await assert.rejects(
    teamService.archive(ids.team),
    (error) => error.status === 409 && error.code === "ACTIVE_PROJECTS_EXIST"
  );
  await assert.rejects(
    teamService.update(ids.team, { departmentId: ids.otherDepartment }),
    (error) => error.status === 409 && error.code === "ACTIVE_PROJECTS_EXIST"
  );
});

test("team department changes reject manager/member conflicts until assignments are corrected", async () => {
  const fixture = createUserServiceFixture();
  const service = createTeamService({
    TeamModel: fixture.TeamModel,
    DepartmentModel: fixture.DepartmentModel,
    UserModel: fixture.UserModel
  });

  await assert.rejects(
    service.update(ids.team, { departmentId: ids.otherDepartment }),
    (error) => error.status === 409 && error.code === "ACTIVE_TEAM_ASSIGNMENT_CONFLICT"
  );

  await service.setManager(ids.team, null);
  await service.removeMember(ids.team, ids.employee);
  await service.removeMember(ids.team, ids.peer);
  for (const user of fixture.users.filter(
    (item) => [ids.manager, ids.employee, ids.peer].includes(item._id)
  )) {
    user.departmentId = ids.otherDepartment;
  }
  const updated = await service.update(ids.team, { departmentId: ids.otherDepartment });
  assert.equal(updated.department.id, ids.otherDepartment);
  const replacementManager = fixture.users.find((item) => item._id === ids.outsider);
  replacementManager.role = "manager";
  await service.setManager(ids.team, ids.outsider);
  assert.equal((await service.getById({ role: "admin" }, ids.team)).manager.id, ids.outsider);
});

test("team creation and member assignment validate active role and department references", async () => {
  const fixture = createUserServiceFixture();
  const service = createTeamService({
    TeamModel: fixture.TeamModel,
    DepartmentModel: fixture.DepartmentModel,
    UserModel: fixture.UserModel
  });
  const input = {
    name: "New Team",
    departmentId: ids.department,
    managerId: ids.manager
  };

  await assert.rejects(
    service.create({ ...input, managerId: ids.employee }, ids.admin),
    (error) => error.status === 400 && error.code === "INVALID_TEAM_ASSIGNMENT"
  );
  const created = await service.create(input, ids.admin);
  assert.equal(created.name, "New Team");
  await assert.rejects(
    service.addMember(ids.team, ids.outsider),
    (error) => error.status === 400 && error.code === "INVALID_TEAM_ASSIGNMENT"
  );
  assert.equal(fixture.teams.length, 2);
});

test("team membership uses duplicate-safe updates and team reads are scoped", async () => {
  const fixture = createUserServiceFixture();
  const service = createTeamService({
    TeamModel: fixture.TeamModel,
    DepartmentModel: fixture.DepartmentModel,
    UserModel: fixture.UserModel
  });
  fixture.users.find((user) => user._id === ids.outsider).departmentId = ids.department;
  const added = await service.addMember(ids.team, ids.outsider);
  assert.equal(added.members.some((member) => member.id === ids.outsider), true);
  await assert.rejects(
    service.addMember(ids.team, ids.outsider),
    (error) => error.status === 409 && error.code === "TEAM_MEMBER_EXISTS"
  );

  const managerTeams = await service.list(
    { _id: ids.manager, role: "manager" },
    { page: 1, limit: 25 }
  );
  assert.equal(managerTeams.teams.length, 1);
  const removed = await service.removeMember(ids.team, ids.outsider);
  assert.equal(removed.members.some((member) => member.id === ids.outsider), false);
  await assert.rejects(
    service.getById({ _id: "400000000000000000000001", role: "employee" }, ids.team),
    (error) => error.status === 404
  );
  const archived = await service.archive(ids.team);
  assert.equal(archived.isActive, false);
});

test("organization validators reject unknown fields and malformed memberships", () => {
  assert.equal(
    createDepartmentSchema.safeParse({ name: "Engineering", isActive: false }).success,
    false
  );
  assert.equal(
    updateDepartmentSchema.safeParse({ isActive: false }).success,
    true
  );
  assert.equal(
    createTeamSchema.safeParse({
      name: "Platform",
      departmentId: ids.department,
      managerId: ids.manager,
      memberIds: [ids.employee, ids.employee]
    }).success,
    false
  );
  assert.equal(
    updateTeamSchema.safeParse({ departmentId: ids.department, isActive: false }).success,
    false
  );
});
