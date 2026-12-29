"use server";

import { z } from "zod";
import { requireCapability } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { parseLocalDate } from "@/lib/jobs";
import { optionalText } from "@/lib/validation";

export type StaffFormState = { error?: string; values?: Record<string, string> };

const money = (label: string, max = 50_000_000) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= max), `${label} must be whole shillings.`)
    .transform((v) => (v === "" ? 0 : Number(v)));
const optDate = (label: string) =>
  z.string().trim().refine((v) => v === "" || parseLocalDate(v) !== null, `${label} is not a valid date.`).transform((v) => (v === "" ? null : parseLocalDate(v)));

const schema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name.").max(120),
  role: z.enum(["DRIVER", "TURNBOY", "MECHANIC", "OFFICE", "OTHER"], "Pick a role."),
  phone: optionalText,
  altPhone: optionalText,
  licenceNumber: optionalText,
  licenceExpiry: optDate("Licence expiry"),
  baseSalary: money("Monthly salary"),
  perTripPay: money("Pay per trip", 5_000_000),
  hiredAt: optDate("Hire date"),
  notes: optionalText,
});

export async function saveEmployee(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const me = await requireCapability("staff:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;
  const id = values.id || null;
  if (d.role !== "DRIVER" && d.perTripPay > 0) return { error: "Only drivers get pay per trip. Set it to 0 for this role.", values };
  const clash = await db.employee.findFirst({
    where: { fullName: { equals: d.fullName, mode: "insensitive" }, ...(d.phone ? { phone: d.phone } : {}), ...(id ? { id: { not: id } } : {}) },
  });
  if (clash && d.phone) return { error: "An employee with that name and phone number already exists.", values };
  if (id) {
    const before = await db.employee.findUnique({ where: { id } });
    if (!before) return { error: "Employee not found.", values };
    await db.employee.update({ where: { id }, data: d });
    const pay: string[] = [];
    if (before.baseSalary !== d.baseSalary) pay.push(`monthly salary ${formatTZS(before.baseSalary)} → ${formatTZS(d.baseSalary)}`);
    if (before.perTripPay !== d.perTripPay) pay.push(`pay per trip ${formatTZS(before.perTripPay)} → ${formatTZS(d.perTripPay)}`);
    await audit(me, pay.length ? "staff.pay" : "staff.edit", "Employee", id, pay.length ? `Changed ${d.fullName}: ${pay.join(", ")}` : `Edited details of ${d.fullName}`);
    flash(`/staff/${id}`, "ok", "Details saved.");
  }
  const e = await db.employee.create({ data: d });
  await audit(me, "staff.create", "Employee", e.id, `Added ${e.fullName} (${e.role.toLowerCase()}) with salary ${formatTZS(e.baseSalary)}${e.perTripPay ? ` and ${formatTZS(e.perTripPay)} per trip` : ""}`);
  flash(`/staff/${e.id}`, "ok", `${e.fullName} was added.`);
}

export async function setEmployeeStatus(formData: FormData) {
  const me = await requireCapability("staff:edit");
  const id = String(formData.get("id") ?? "");
  const status = z.enum(["ACTIVE", "ON_LEAVE", "TERMINATED"]).safeParse(formData.get("status"));
  const path = `/staff/${id}`;
  if (!status.success) flash(path, "error", "Pick a status.");
  const person = await db.employee.findUnique({ where: { id } });
  if (!person) flash("/staff", "error", "Employee not found.");
  if (status.data !== "ACTIVE") {
    const open = await db.job.count({ where: { driverId: id, status: { in: ["ASSIGNED", "IN_TRANSIT"] } } });
    if (open > 0) flash(path, "error", `This driver still has ${open} open job${open === 1 ? "" : "s"}. Reassign or finish them first.`);
  }
  await db.employee.update({ where: { id }, data: { status: status.data } });
  await audit(me, "staff.status", "Employee", id, `Changed ${person.fullName} from ${person.status.toLowerCase().replace("_", " ")} to ${status.data.toLowerCase().replace("_", " ")}`);
  flash(path, "ok", "Status updated.");
}
