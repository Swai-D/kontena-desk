import "server-only";
import { db } from "@/lib/db";
import type { JobStatus } from "@/generated/prisma/client";

/** Next number like J-2026-0042. Callers retry on a unique-constraint clash. */
export async function nextJobNumber(attempt = 0): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `J-${year}-`;
  const last = await db.job.findFirst({
    where: { jobNumber: { startsWith: prefix } },
    orderBy: { jobNumber: "desc" },
    select: { jobNumber: true },
  });
  const n = last ? Number(last.jobNumber.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n + attempt).padStart(4, "0")}`;
}

/** A date typed as yyyy-mm-dd, read as midnight in Dar es Salaam. */
export function parseLocalDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00+03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const todayInputValue = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date());

export const openStatuses: JobStatus[] = ["PENDING", "ASSIGNED", "IN_TRANSIT"];

/** Why this truck and driver cannot be put on a job, or null if they can. */
export async function assignmentProblem(truckId: string, driverId: string): Promise<string | null> {
  const [truck, driver] = await Promise.all([
    db.truck.findUnique({ where: { id: truckId } }),
    db.employee.findUnique({ where: { id: driverId } }),
  ]);
  if (!truck) return "Truck not found.";
  if (!driver || driver.role !== "DRIVER") return "Driver not found.";
  if (truck.status === "MAINTENANCE" || truck.status === "INACTIVE") return `${truck.plateNumber} is not available (${truck.status.toLowerCase()}).`;
  if (driver.status !== "ACTIVE") return `${driver.fullName} is not active.`;
  return null;
}

/** A date typed as yyyy-mm-dd, stored as that calendar day (for date-only columns). */
export function parseDayOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}
