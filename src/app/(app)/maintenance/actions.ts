"use server";

import { z } from "zod";
import { requireCapability } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { safeReturn } from "@/lib/fleet";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { optionalText } from "@/lib/validation";

const num = (label: string, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= max), `${label} must be a whole number.`)
    .transform((v) => (v === "" ? null : Number(v)));
const optDate = (label: string) =>
  z.string().trim().refine((v) => v === "" || parseLocalDate(v) !== null, `${label} is not a valid date.`).transform((v) => (v === "" ? null : parseLocalDate(v)));

const addSchema = z.object({
  truckId: z.string().min(1, "Pick a truck."),
  title: z.string().trim().min(2, "Describe the service, e.g. Oil change.").max(120),
  dueDate: optDate("Due date"),
  dueOdometerKm: num("Due odometer", 5_000_000),
  vendor: optionalText,
});

export async function addService(formData: FormData) {
  await requireCapability("maintenance:edit");
  const back = safeReturn(formData.get("returnTo"), "/maintenance");
  const parsed = addSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(back, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  if (!d.dueDate && d.dueOdometerKm === null) flash(back, "error", "Enter a due date, a due odometer reading, or both.");
  if (!(await db.truck.findUnique({ where: { id: d.truckId } }))) flash(back, "error", "Truck not found.");
  await db.serviceRecord.create({ data: { truckId: d.truckId, title: d.title, dueDate: d.dueDate, dueOdometerKm: d.dueOdometerKm, vendor: d.vendor } });
  flash(back, "ok", "Service scheduled.");
}

const doneSchema = z.object({
  id: z.string().min(1),
  doneAt: optDate("Date done"),
  odometerKm: num("Odometer", 5_000_000),
  cost: num("Cost", 100_000_000),
  vendor: optionalText,
});

export async function completeService(formData: FormData) {
  const me = await requireCapability("maintenance:edit");
  const back = safeReturn(formData.get("returnTo"), "/maintenance");
  const parsed = doneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(back, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  const record = await db.serviceRecord.findUnique({ where: { id: d.id }, include: { truck: true } });
  if (!record) flash(back, "error", "Service not found.");
  if (record!.doneAt) flash(back, "error", "That service is already marked done.");
  const doneAt = d.doneAt ?? parseLocalDate(todayInputValue())!;
  await db.$transaction(async (tx) => {
    const res = await tx.serviceRecord.updateMany({
      where: { id: d.id, doneAt: null },
      data: { doneAt, odometerKm: d.odometerKm, cost: d.cost, vendor: d.vendor ?? record!.vendor },
    });
    if (res.count === 0) return;
    if (d.odometerKm && d.odometerKm > record!.truck.odometerKm) {
      await tx.truck.update({ where: { id: record!.truckId }, data: { odometerKm: d.odometerKm } });
    }
    if (d.cost) {
      await tx.expense.create({
        data: { category: "REPAIRS", amount: d.cost, date: doneAt, truckId: record!.truckId, odometerKm: d.odometerKm, description: `Service: ${record!.title}` },
      });
    }
  });
  await audit(me, "maintenance.done", "ServiceRecord", d.id, `Completed service "${record!.title}" on ${record!.truck.plateNumber}${d.cost ? ` for ${formatTZS(d.cost)}` : ""}`);
  flash(back, "ok", d.cost ? "Marked done and the cost recorded as an expense." : "Marked done.");
}

export async function deleteService(formData: FormData) {
  const me = await requireCapability("maintenance:edit");
  const back = safeReturn(formData.get("returnTo"), "/maintenance");
  const svcId = String(formData.get("id") ?? "");
  const svc = await db.serviceRecord.findUnique({ where: { id: svcId }, include: { truck: { select: { plateNumber: true } } } });
  // Only services not done yet can be removed; finished ones are history (and may have an expense).
  const res = await db.serviceRecord.deleteMany({ where: { id: String(formData.get("id") ?? ""), doneAt: null } });
  if (res.count && svc) await audit(me, "maintenance.delete", "ServiceRecord", svcId, `Removed scheduled service "${svc.title}" from ${svc.truck.plateNumber}`);
  flash(back, res.count ? "ok" : "error", res.count ? "Scheduled service removed." : "Only scheduled services can be removed.");
}
