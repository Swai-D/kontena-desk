import type { UserRole } from "@/generated/prisma/client";

/**
 * Which parts of the app each role can open. "/" (dashboard) is open to everyone.
 * Entries are path prefixes: "/reports/sales" also covers "/reports/sales/anything".
 */
const allowed: Record<Exclude<UserRole, "OWNER" | "MANAGER">, string[]> = {
  DISPATCHER: [
    "/assistant",
    "/jobs",
    "/customers",
    "/rates",
    "/locations",
    "/trucks",
    "/trailers",
    "/tracking",
    "/attendance",
    "/reports/daily-operations",
    "/reports/staff-daily",
  ],
  ACCOUNTANT: [
    "/assistant",
    "/receivables",
    "/trailers",
    "/customers",
    "/rates",
    "/invoices",
    "/payments",
    "/expenses",
    "/payroll",
    "/cashflow",
    "/reports/sales",
    "/reports/expenses",
    "/reports/profit",
  ],
  STORE_KEEPER: ["/assistant", "/inventory", "/maintenance", "/reports/inventory"],
  DRIVER: ["/driver"],
};

/** Owners can do everything; managers can do everything except manage users. */
const managerDenied = ["/settings/users", "/settings/audit", "/settings/ai", "/settings/system"];

const matches = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(prefix + "/");

export function canAccess(role: UserRole, pathname: string): boolean {
  // Drivers get their own home page instead of the company dashboard.
  if (pathname === "/") return role !== "DRIVER";
  if (pathname === "/forbidden") return true;
  // The help centre is open to every signed-in person.
  if (pathname === "/help" || matches(pathname, "/help")) return true;
  // Everyone can open their own account page.
  if (pathname === "/settings" || matches(pathname, "/settings/account")) return true;
  if (role === "OWNER") return true;
  if (role === "MANAGER") return !managerDenied.some((p) => matches(pathname, p));
  // Pages that only group other pages stay visible if any child is allowed.
  if (pathname === "/reports") return allowed[role].some((p) => p.startsWith("/reports/"));
  return allowed[role].some((p) => matches(pathname, p));
}

export const roleLabels: Record<UserRole, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  DISPATCHER: "Dispatcher",
  ACCOUNTANT: "Accountant",
  STORE_KEEPER: "Store keeper",
  DRIVER: "Driver",
};

export const roleDescriptions: Record<UserRole, string> = {
  OWNER: "Everything, including users",
  MANAGER: "Everything except user management",
  DISPATCHER: "Jobs, customers, rates, trucks, live tracking, attendance, operations reports",
  ACCOUNTANT: "Invoices, payments, overdue follow-up and statements, expenses, payroll, cash flow, sales and expenses reports",
  STORE_KEEPER: "Inventory, maintenance, inventory report",
  DRIVER: "Only their own trips: start and deliver (linked to a driver record)",
};

export type Capability = "customers:edit" | "locations:edit" | "rates:edit" | "jobs:edit" | "jobs:price" | "trucks:edit" | "trailers:edit" | "maintenance:edit" | "staff:edit" | "attendance:edit" | "expenses:edit" | "expenses:delete" | "invoices:edit" | "inventory:edit" | "payroll:edit" | "import:edit";

/** Who may change data (as opposed to just viewing a page they can open). */
const capabilities: Record<UserRole, Capability[]> = {
  OWNER: ["customers:edit", "locations:edit", "rates:edit", "jobs:edit", "jobs:price", "trucks:edit", "trailers:edit", "maintenance:edit", "staff:edit", "attendance:edit", "expenses:edit", "expenses:delete", "invoices:edit", "inventory:edit", "payroll:edit", "import:edit"],
  MANAGER: ["customers:edit", "locations:edit", "rates:edit", "jobs:edit", "jobs:price", "trucks:edit", "trailers:edit", "maintenance:edit", "staff:edit", "attendance:edit", "expenses:edit", "expenses:delete", "invoices:edit", "inventory:edit", "payroll:edit", "import:edit"],
  DISPATCHER: ["customers:edit", "locations:edit", "jobs:edit", "attendance:edit"],
  ACCOUNTANT: ["customers:edit", "expenses:edit", "invoices:edit", "payroll:edit"],
  STORE_KEEPER: ["maintenance:edit", "inventory:edit"],
  DRIVER: [],
};

export const can = (role: UserRole, capability: Capability): boolean => capabilities[role].includes(capability);
