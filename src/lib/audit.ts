import "server-only";
import { db } from "@/lib/db";

type Actor = { id: string; name: string } | null;

/**
 * Records who did what, for the owner's Activity Log. Never put passwords, tokens or other secrets in
 * `summary`. A logging problem must not undo or block the real change, so errors are only reported.
 *
 * `action` is "<group>.<what>", e.g. "invoice.void"; the group is used for filtering on the page.
 */
export async function audit(actor: Actor, action: string, entity: string, entityId: string | null, summary: string): Promise<void> {
  try {
    await db.auditLog.create({
      data: { userId: actor?.id ?? null, userName: actor?.name ?? "Not signed in", action, entity, entityId, summary: summary.slice(0, 400) },
    });
  } catch (error) {
    console.error("Audit log write failed:", action, error);
  }
}

export async function jobLabel(id: string): Promise<string> {
  return (await db.job.findUnique({ where: { id }, select: { jobNumber: true } }))?.jobNumber ?? "a job";
}

export async function invoiceLabel(id: string): Promise<string> {
  return (await db.invoice.findUnique({ where: { id }, select: { number: true } }))?.number ?? "an invoice";
}

/** Page filter groups: the part of `action` before the dot. */
export const auditGroups: Record<string, string> = {
  auth: "Sign-ins and passwords",
  user: "Users",
  job: "Jobs",
  invoice: "Invoices and payments",
  expense: "Expenses",
  payroll: "Payroll",
  rate: "Route rates",
  customer: "Customers",
  staff: "Staff",
  truck: "Trucks",
  inventory: "Inventory",
  maintenance: "Maintenance",
  import: "Data import",
  ai: "AI assistant",
};
