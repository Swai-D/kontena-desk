import "server-only";
import type { UserRole } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { canAccess } from "@/lib/auth/permissions";

export type ChecklistStep = { key: string; title: string; hint: string; href: string; guide: string; done: boolean; optional?: boolean };
export type Checklist = { hidden: boolean; steps: ChecklistStep[]; done: number; total: number; percent: number };

type StepDef = Omit<ChecklistStep, "done">;

/**
 * The first things to do in a new company, in a sensible order. A step ticks by itself when the work exists in the
 * database, so nobody ticks anything by hand. A person only sees the steps for pages their role can open.
 */
const STEPS: StepDef[] = [
  { key: "locations", title: "Add your locations", hint: "The ports, depots and yards you collect from or deliver to.", href: "/locations", guide: "customers-and-prices/locations" },
  { key: "customers", title: "Add your first customer", hint: "A shipping line, depot or clearing agent you haul for.", href: "/customers", guide: "customers-and-prices/customers" },
  { key: "rates", title: "Set your route prices", hint: "The fixed price for each route and container size.", href: "/rates", guide: "customers-and-prices/route-rates" },
  { key: "trucks", title: "Add your trucks", hint: "Plate number, make and status of every truck.", href: "/trucks", guide: "fleet-and-people/add-a-truck" },
  { key: "trailers", title: "Add your trailers", hint: "The trailers you rent: owner, plate number and monthly rent.", href: "/trailers", guide: "fleet-and-people/trailers" },
  { key: "staff", title: "Add your drivers and staff", hint: "Their pay: monthly salary and pay per trip.", href: "/staff", guide: "fleet-and-people/drivers-and-staff" },
  { key: "driverLogins", title: "Give drivers their own login", hint: "So each driver can start and deliver trips on a phone.", href: "/settings/users", guide: "account-and-settings/users-and-roles" },
  { key: "team", title: "Add your team members", hint: "Create their logins and choose their roles.", href: "/settings/users", guide: "account-and-settings/users-and-roles" },
  { key: "tracking", title: "Link a GPS tracker to a truck (optional)", hint: "Only needed for the Live Tracking map.", href: "/trucks", guide: "jobs/live-tracking", optional: true },
  { key: "job", title: "Create your first job", hint: "Pick the customer, the route and the container.", href: "/jobs/new", guide: "jobs/create-a-job" },
  { key: "delivered", title: "Deliver a job", hint: "Assign a truck and driver, then mark the job delivered.", href: "/jobs", guide: "jobs/the-job-page" },
  { key: "invoice", title: "Create your first invoice", hint: "Bill a customer for delivered jobs.", href: "/invoices/new", guide: "money/create-an-invoice" },
  { key: "payment", title: "Record a payment", hint: "When a customer pays an invoice, record it.", href: "/payments", guide: "money/payments" },
  { key: "expense", title: "Record an expense", hint: "Fuel, repairs, tolls and other costs.", href: "/expenses", guide: "money/expenses" },
  { key: "inventory", title: "Add your stock items", hint: "Tyres, oil and spare parts you keep.", href: "/inventory/new", guide: "stock-and-reports/inventory" },
  { key: "ai", title: "Set up the AI Advisor (optional)", hint: "Choose an AI model and save its key so the team can ask business questions.", href: "/settings/ai", guide: "account-and-settings/ai-settings", optional: true },
];

export async function getChecklist(user: { id: string; role: UserRole }): Promise<Checklist> {
  const [me, aiRow, locations, customers, rates, trucks, trailers, staff, driverLogins, team, tracking, job, delivered, invoice, payment, expense, inventory] =
    await Promise.all([
      db.user.findUnique({ where: { id: user.id }, select: { checklistHidden: true } }),
      db.aiSettings.findUnique({ where: { id: 1 }, select: { keys: true } }),
      db.location.count(),
      db.customer.count(),
      db.routeRate.count(),
      db.truck.count(),
      db.trailer.count(),
      db.employee.count(),
      db.user.count({ where: { role: "DRIVER" } }),
      db.user.count({ where: { isActive: true, role: { not: "DRIVER" } } }),
      db.truck.count({ where: { trackerId: { not: null } } }),
      db.job.count(),
      db.job.count({ where: { status: "DELIVERED" } }),
      db.invoice.count(),
      db.payment.count(),
      db.expense.count(),
      db.inventoryItem.count(),
    ]);
  const doneBy: Record<string, boolean> = {
    locations: locations > 0,
    customers: customers > 0,
    rates: rates > 0,
    trucks: trucks > 0,
    trailers: trailers > 0,
    staff: staff > 0,
    driverLogins: driverLogins > 0,
    team: team > 1,
    tracking: tracking > 0,
    job: job > 0,
    delivered: delivered > 0,
    invoice: invoice > 0,
    payment: payment > 0,
    expense: expense > 0,
    inventory: inventory > 0,
    ai: Object.keys((aiRow?.keys ?? {}) as object).length > 0,
  };
  const steps = STEPS.filter((s) => canAccess(user.role, s.href)).map((s) => ({ ...s, done: !!doneBy[s.key] }));
  const done = steps.filter((s) => s.done).length;
  return { hidden: !!me?.checklistHidden, steps, done, total: steps.length, percent: steps.length ? Math.round((done / steps.length) * 100) : 100 };
}
