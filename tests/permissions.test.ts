import assert from "node:assert/strict";
import test from "node:test";
import { can, canAccess, type Capability } from "../src/lib/auth/permissions";
import { navigationFor } from "../src/lib/nav";

const roles = ["OWNER", "MANAGER", "DISPATCHER", "ACCOUNTANT", "STORE_KEEPER", "DRIVER"] as const;
const allCapabilities: Capability[] = [
  "customers:edit",
  "locations:edit",
  "rates:edit",
  "jobs:edit",
  "jobs:price",
  "trucks:edit",
  "trailers:edit",
  "maintenance:edit",
  "staff:edit",
  "attendance:edit",
  "expenses:edit",
  "expenses:delete",
  "invoices:edit",
  "inventory:edit",
  "payroll:edit",
  "import:edit",
];

const expectedCapabilities: Record<(typeof roles)[number], Capability[]> = {
  OWNER: allCapabilities,
  MANAGER: allCapabilities,
  DISPATCHER: ["customers:edit", "locations:edit", "jobs:edit", "attendance:edit"],
  ACCOUNTANT: ["customers:edit", "expenses:edit", "invoices:edit", "payroll:edit"],
  STORE_KEEPER: ["maintenance:edit", "inventory:edit"],
  DRIVER: [],
};

test("capability matrix matches each role's permissions", () => {
  for (const role of roles) {
    for (const capability of allCapabilities) {
      assert.equal(
        can(role, capability),
        expectedCapabilities[role].includes(capability),
        `${role} ${capability}`,
      );
    }
  }
});

test("only owners and managers can import data", () => {
  for (const role of roles) {
    assert.equal(can(role, "import:edit"), role === "OWNER" || role === "MANAGER", `${role} import:edit`);
    assert.equal(canAccess(role, "/settings/import"), role === "OWNER" || role === "MANAGER", `${role} /settings/import`);
  }
});

test("owner can open every page", () => {
  for (const path of ["/", "/jobs", "/invoices", "/payroll", "/settings/users", "/settings/audit", "/settings/import", "/anything"]) {
    assert.equal(canAccess("OWNER", path), true, path);
  }
});

test("manager can open everything except user management and activity log", () => {
  for (const path of ["/", "/jobs", "/invoices", "/payroll", "/settings/account", "/settings/import"]) {
    assert.equal(canAccess("MANAGER", path), true, path);
  }
  for (const path of ["/settings/users", "/settings/users/1", "/settings/audit", "/settings/audit/1"]) {
    assert.equal(canAccess("MANAGER", path), false, path);
  }
});

test("dispatcher access is limited to operations pages", () => {
  for (const path of [
    "/",
    "/jobs",
    "/jobs/new",
    "/customers",
    "/rates",
    "/locations",
    "/trucks",
    "/tracking",
    "/attendance",
    "/reports",
    "/reports/daily-operations",
    "/reports/staff-daily",
    "/settings",
    "/settings/account",
    "/forbidden",
  ]) {
    assert.equal(canAccess("DISPATCHER", path), true, path);
  }
  for (const path of [
    "/invoices",
    "/payments",
    "/expenses",
    "/payroll",
    "/cashflow",
    "/inventory",
    "/maintenance",
    "/staff",
    "/reports/sales",
    "/reports/inventory",
    "/settings/import",
    "/settings/users",
  ]) {
    assert.equal(canAccess("DISPATCHER", path), false, path);
  }
});

test("accountant access is limited to finance and allowed reference pages", () => {
  for (const path of [
    "/",
    "/customers",
    "/rates",
    "/invoices",
    "/payments",
    "/expenses",
    "/payroll",
    "/cashflow",
    "/reports",
    "/reports/sales",
    "/reports/expenses",
    "/settings/account",
  ]) {
    assert.equal(canAccess("ACCOUNTANT", path), true, path);
  }
  for (const path of [
    "/jobs",
    "/trucks",
    "/staff",
    "/inventory",
    "/maintenance",
    "/reports/daily-operations",
    "/reports/staff-daily",
    "/reports/inventory",
    "/settings/import",
  ]) {
    assert.equal(canAccess("ACCOUNTANT", path), false, path);
  }
});

test("store keeper access is limited to inventory and maintenance", () => {
  for (const path of ["/", "/inventory", "/maintenance", "/reports", "/reports/inventory", "/settings/account"]) {
    assert.equal(canAccess("STORE_KEEPER", path), true, path);
  }
  for (const path of ["/jobs", "/invoices", "/payroll", "/reports/sales", "/settings/import", "/settings/users"]) {
    assert.equal(canAccess("STORE_KEEPER", path), false, path);
  }
});

test("driver only sees their own work and account pages", () => {
  for (const path of ["/driver", "/driver/jobs/1", "/forbidden", "/settings", "/settings/account"]) {
    assert.equal(canAccess("DRIVER", path), true, path);
  }
  for (const path of ["/", "/jobs", "/invoices", "/inventory", "/reports", "/settings/import", "/settings/users"]) {
    assert.equal(canAccess("DRIVER", path), false, path);
  }
});

test("path prefixes only match whole path segments", () => {
  assert.equal(canAccess("DISPATCHER", "/jobs-archive"), false);
  assert.equal(canAccess("DISPATCHER", "/reports/daily-operations-extra"), false);
  assert.equal(canAccess("ACCOUNTANT", "/invoices/123/receipt"), true);
  assert.equal(canAccess("DISPATCHER", "/settings/accounting"), false);
});

test("the Import Data navigation item is visible only to owners and managers", () => {
  for (const role of roles) {
    const labels = navigationFor(role).flatMap((section) =>
      section.items.flatMap((item) => (item.children ? item.children.map((child) => child.label) : [item.label])),
    );
    assert.equal(labels.includes("Import Data"), role === "OWNER" || role === "MANAGER", role);
  }
});

test("trailers: dispatcher and accountant can view but not edit; store keeper and driver cannot open", () => {
  for (const path of ["/trailers", "/trailers/owners", "/trailers/abc"]) {
    for (const role of ["OWNER", "MANAGER", "DISPATCHER", "ACCOUNTANT"] as const) {
      assert.equal(canAccess(role, path), true, `${role} ${path}`);
    }
    for (const role of ["STORE_KEEPER", "DRIVER"] as const) {
      assert.equal(canAccess(role, path), false, `${role} ${path}`);
    }
  }
  assert.equal(can("DISPATCHER", "trailers:edit"), false);
  assert.equal(can("ACCOUNTANT", "trailers:edit"), false);
  assert.equal(can("MANAGER", "trailers:edit"), true);
});
