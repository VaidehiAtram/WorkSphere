import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertLocalDevelopmentDatabase,
  assertRecordMatches,
  parseDemoCredentialsCsv
} from "../scripts/seedDemo.js";

test("demo seed accepts only the local development worksphere database", () => {
  assert.doesNotThrow(() => assertLocalDevelopmentDatabase({
    NODE_ENV: "development",
    MONGO_URI: "mongodb://127.0.0.1:27017/worksphere"
  }));
  assert.doesNotThrow(() => assertLocalDevelopmentDatabase({
    NODE_ENV: "development",
    MONGO_URI: "mongodb://localhost:27017/worksphere?replicaSet=rs0"
  }));
  for (const env of [
    { NODE_ENV: "production", MONGO_URI: "mongodb://localhost:27017/worksphere" },
    { NODE_ENV: "test", MONGO_URI: "mongodb://localhost:27017/worksphere" },
    { NODE_ENV: "development", MONGO_URI: "mongodb://db.example.test/worksphere" },
    { NODE_ENV: "development", MONGO_URI: "mongodb://localhost:27017/production" },
    { NODE_ENV: "development", MONGO_URI: "mongodb+srv://localhost/worksphere" },
    { NODE_ENV: "development", MONGO_URI: "" }
  ]) {
    assert.throws(() => assertLocalDevelopmentDatabase(env));
  }
});

test("credentials CSV must contain the complete matching demo account set", () => {
  const account = {
    name: "Demo Manager",
    email: "manager@demo.worksphere.test",
    role: "manager",
    department: "Software Engineering",
    team: "Product Engineering"
  };
  const csv = [
    "Name,Email,Password,Role,Department,Team",
    '"Demo Manager","manager@demo.worksphere.test","private-demo-password-123","manager","Software Engineering","Product Engineering"'
  ].join("\r\n");
  const credentials = parseDemoCredentialsCsv(csv, [account]);
  assert.equal(credentials.get(account.email).password, "private-demo-password-123");
  assert.throws(() => parseDemoCredentialsCsv(csv, [account, {
    ...account,
    name: "Another Manager",
    email: "another@demo.worksphere.test"
  }]));
  assert.throws(() => parseDemoCredentialsCsv(csv.replace("Demo Manager", "Someone Else"), [account]));
  assert.throws(() => parseDemoCredentialsCsv(
    csv.replace("private-demo-password-123", "short"),
    [account]
  ));
});

test("stable record matching reuses exact records and rejects conflicting records", () => {
  const existing = {
    name: "Product Engineering",
    isActive: true,
    memberIds: ["user-b", "user-a"]
  };
  assert.doesNotThrow(() => assertRecordMatches(existing, {
    name: "Product Engineering",
    isActive: true,
    memberIds: ["user-a", "user-b"]
  }, ["name", "isActive", "memberIds"], "team"));
  assert.throws(() => assertRecordMatches(existing, {
    ...existing,
    isActive: false
  }, ["name", "isActive"], "team"), /conflicts/);
});
