import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";

process.env.JWT_SECRET = "a".repeat(64);
process.env.CLIENT_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";

const { createApp } = await import("../src/app.js");
const { getAuthConfig } = await import("../src/config/auth.js");
const { getAuthCookieOptions } = await import("../src/config/auth.js");
const { default: User } = await import("../src/models/User.js");

const accounts = new Map();
const accountByEmail = (email) =>
  [...accounts.values()].find((account) => account.email === email) ?? null;

const asQuery = (result) => ({
  select() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(result).then(resolve, reject);
  }
});

class FakeUserModel {
  static findOne({ email }) {
    return asQuery(accountByEmail(email));
  }

  static findById(id) {
    return Promise.resolve(accounts.get(String(id)) ?? null);
  }

  static async create(input) {
    const duplicate = accountByEmail(input.email);
    if (duplicate) {
      const error = new Error("Duplicate email");
      error.code = 11000;
      throw error;
    }

    const user = { _id: `user-${accounts.size + 1}`, isActive: true, ...input };
    accounts.set(String(user._id), user);
    return user;
  }
}

const config = {
  ...getAuthConfig(),
  jwtSecret: "test-only-jwt-secret-that-is-long-enough"
};
const origin = config.clientOrigin;
let server;
let baseUrl;
let adminCookie;
let managerCookie;
let adminUser;
let managerUser;

const request = (path, options = {}) =>
  fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.method && options.method !== "GET" ? { origin } : {}),
      ...options.headers
    }
  });

const cookieFrom = (response) => {
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie, "expected Set-Cookie response header");
  return setCookie.split(";", 1)[0];
};

const login = async (email, password) =>
  request("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });

before(async () => {
  const adminPassword = "admin-password-for-tests";
  const managerPassword = "manager-password-for-tests";
  adminUser = await FakeUserModel.create({
    name: "Test Admin",
    email: "admin@example.test",
    passwordHash: await bcrypt.hash(adminPassword, 4),
    role: "admin"
  });
  managerUser = await FakeUserModel.create({
    name: "Test Manager",
    email: "manager@example.test",
    passwordHash: await bcrypt.hash(managerPassword, 4),
    role: "manager"
  });
  const app = createApp({ UserModel: FakeUserModel, config, loginLimit: 50 });
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("login issues an HttpOnly cookie and returns only safe user fields", async () => {
  const response = await login(adminUser.email, "admin-password-for-tests");
  const body = await response.json();
  const setCookie = response.headers.get("set-cookie");

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.deepEqual(body.data.user, {
    id: String(adminUser._id),
    name: adminUser.name,
    email: adminUser.email,
    role: "admin"
  });
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.doesNotMatch(JSON.stringify(body), /passwordHash|token/i);
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  adminCookie = cookieFrom(response);
});

test("production cookies are Secure and the health endpoint remains available", async () => {
  const productionConfig = getAuthConfig({
    JWT_SECRET: "b".repeat(64),
    CLIENT_URL: "https://work.example",
    NODE_ENV: "production"
  });
  const health = await request("/api/v1/health");

  assert.equal(getAuthCookieOptions(productionConfig).secure, true);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).success, true);
});

test("authentication configuration requires an explicit supported environment and key format", () => {
  assert.throws(() =>
    getAuthConfig({
      JWT_SECRET: "too-short",
      CLIENT_URL: origin,
      NODE_ENV: "production"
    })
  );
  assert.throws(() =>
    getAuthConfig({
      JWT_SECRET: "c".repeat(64),
      CLIENT_URL: origin
    })
  );
});

test("User schema requires a supported role and excludes password hashes by default", async () => {
  const schema = User.schema;
  assert.equal(schema.path("passwordHash").options.select, false);
  assert.deepEqual(schema.path("role").enumValues, ["admin", "manager", "employee"]);
  await assert.rejects(
    new User({
      name: "Invalid Role",
      email: "invalid-role@example.test",
      passwordHash: "hashed",
      role: "owner"
    }).validate()
  );
});

test("invalid credentials return the same generic unauthorized response", async () => {
  const wrongPassword = await login(adminUser.email, "incorrect-password");
  const unknownUser = await login("unknown@example.test", "incorrect-password");

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownUser.status, 401);
  assert.deepEqual(await wrongPassword.json(), await unknownUser.json());
});

test("session endpoint requires a valid cookie and returns the current active user", async () => {
  const unauthorized = await request("/api/v1/auth/me");
  const authorized = await request("/api/v1/auth/me", {
    headers: { cookie: adminCookie }
  });
  const body = await authorized.json();

  assert.equal(unauthorized.status, 401);
  assert.equal(authorized.status, 200);
  assert.equal(body.data.user.role, "admin");
  assert.equal("passwordHash" in body.data.user, false);
});

test("logout clears the authentication cookie and rejects requests without an allowed origin", async () => {
  const logout = await request("/api/v1/auth/logout", { method: "POST" });
  const blocked = await request("/api/v1/auth/logout", {
    method: "POST",
    headers: { origin: "https://attacker.example" }
  });

  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /worksphere_token=/);
  assert.match(logout.headers.get("set-cookie"), /Expires=/i);
  assert.equal(blocked.status, 403);
});

test("admin-only user creation hashes passwords and blocks other roles", async () => {
  const managerLogin = await login(managerUser.email, "manager-password-for-tests");
  managerCookie = cookieFrom(managerLogin);

  const invalidDirectoryQuery = await request("/api/v1/users?limit=101", {
    headers: { cookie: managerCookie }
  });
  assert.equal(invalidDirectoryQuery.status, 400);

  const forbiddenProfileUpdate = await request(
    "/api/v1/users/100000000000000000000001",
    {
      method: "PATCH",
      headers: { cookie: managerCookie },
      body: JSON.stringify({ role: "admin" })
    }
  );
  assert.equal(forbiddenProfileUpdate.status, 403);

  const forbiddenDepartmentCreate = await request("/api/v1/departments", {
    method: "POST",
    headers: { cookie: managerCookie },
    body: JSON.stringify({ name: "Restricted Department" })
  });
  const forbiddenTeamCreate = await request("/api/v1/teams", {
    method: "POST",
    headers: { cookie: managerCookie },
    body: JSON.stringify({
      name: "Restricted Team",
      departmentId: "200000000000000000000001",
      managerId: "100000000000000000000002"
    })
  });
  assert.equal(forbiddenDepartmentCreate.status, 403);
  assert.equal(forbiddenTeamCreate.status, 403);

  const forbidden = await request("/api/v1/users", {
    method: "POST",
    headers: { cookie: managerCookie },
    body: JSON.stringify({
      name: "New Employee",
      email: "new@example.test",
      password: "a-secure-password-123",
      role: "employee"
    })
  });
  assert.equal(forbidden.status, 403);

  managerUser.role = "admin";
  const promotedRoleAccess = await request("/api/v1/users", {
    method: "POST",
    headers: { cookie: managerCookie },
    body: JSON.stringify({
      name: "Role Updated",
      email: "role-updated@example.test",
      password: "a-secure-password-123",
      role: "employee"
    })
  });
  assert.equal(promotedRoleAccess.status, 201);

  const created = await request("/api/v1/users", {
    method: "POST",
    headers: { cookie: adminCookie },
    body: JSON.stringify({
      name: "New Employee",
      email: "new@example.test",
      password: "a-secure-password-123",
      role: "employee"
    })
  });
  const body = await created.json();

  assert.equal(created.status, 201);
  assert.equal(body.data.user.role, "employee");
  assert.equal("passwordHash" in body.data.user, false);
  assert.notEqual(accountByEmail("new@example.test").passwordHash, "a-secure-password-123");
  assert.equal(await bcrypt.compare(
    "a-secure-password-123",
    accountByEmail("new@example.test").passwordHash
  ), true);
});

test("unknown registration endpoint is not exposed and malformed users are rejected", async () => {
  const registration = await request("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      name: "No Public Signup",
      email: "public@example.test",
      password: "a-secure-password-123",
      role: "admin"
    })
  });
  const invalidUser = await request("/api/v1/users", {
    method: "POST",
    headers: { cookie: adminCookie },
    body: JSON.stringify({
      name: "Invalid",
      email: "invalid@example.test",
      password: "short",
      role: "superadmin"
    })
  });

  assert.equal(registration.status, 404);
  assert.equal(invalidUser.status, 400);
});

test("login attempts are rate limited", async () => {
  const limitedServer = createApp({
    UserModel: FakeUserModel,
    config,
    loginLimit: 1
  }).listen(0);

  await new Promise((resolve, reject) => {
    limitedServer.once("listening", resolve);
    limitedServer.once("error", reject);
  });

  try {
    const url = `http://127.0.0.1:${limitedServer.address().port}/api/v1/auth/login`;
    const sendLogin = () =>
      fetch(url, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({
          email: "missing@example.test",
          password: "not-the-password"
        })
      });

    assert.equal((await sendLogin()).status, 401);
    assert.equal((await sendLogin()).status, 429);
  } finally {
    await new Promise((resolve, reject) => {
      limitedServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("disabled accounts cannot use existing authentication cookies", async () => {
  managerUser.isActive = false;
  const response = await request("/api/v1/auth/me", {
    headers: { cookie: managerCookie }
  });

  assert.equal(response.status, 401);
});
