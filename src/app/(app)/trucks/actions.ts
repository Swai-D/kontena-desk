"use server";

import { z } from "zod";
import { requireCapability } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { flash } from "@/lib/flash";
import { parseLocalDate } from "@/lib/jobs";
import { optionalText } from "@/lib/validation";
import { safeReturn } from "@/lib/fleet";

export type TruckFormState = { error?: string; values?: Record<string, string> };

const intField = (label: string, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= max), `${label} must be a whole number.`)
    .transform((v) => (v === "" ? null : Number(v)));

const truckSchema = z.object({
  plateNumber: z.string().trim().min(3, "Enter the plate number.").max(20).transform((v) => v.toUpperCase().replace(/\s+/g, " ")),
  trackerId: optionalText,
  make: optionalText,
  model: optionalText,
  year: intField("Year", 2100).refine((v) => v === null || v >= 1980, "Year must be 1980 or later."),
  fuelType: z.string().trim().min(1).max(30),
  odometerKm: intField("Odometer", 5_000_000),
  notes: optionalText,
});

export async function saveTruck(_prev: TruckFormState, formData: FormData): Promise<TruckFormState> {
  const me = await requireCapability("trucks:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = truckSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;
  const id = values.id || null;
  const clash = await db.truck.findFirst({ where: { plateNumber: { equals: d.plateNumber, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (clash) return { error: "A truck with that plate number already exists.", values };
  if (d.trackerId && (await db.truck.findFirst({ where: { trackerId: d.trackerId, ...(id ? { id: { not: id } } : {}) } }))) {
    return { error: "Another truck already uses that tracker ID.", values };
  }
  const data = { trackerId: d.trackerId || null, plateNumber: d.plateNumber, make: d.make, model: d.model, year: d.year, fuelType: d.fuelType, odometerKm: d.odometerKm ?? 0, notes: d.notes };
  if (id) {
    if (!(await db.truck.findUnique({ where: { id } }))) return { error: "Truck not found.", values };
    await db.truck.update({ where: { id }, data });
    await audit(me, "truck.edit", "Truck", id, `Edited truck ${d.plateNumber}`);
    flash(`/trucks/${id}`, "ok", "Truck updated.");
  }
  const t = await db.truck.create({ data });
  await audit(me, "truck.create", "Truck", t.id, `Added truck ${t.plateNumber}`);
  flash(`/trucks/${t.id}`, "ok", `${t.plateNumber} was added.`);
}

export async function setTruckStatus(formData: FormData) {
  const me = await requireCapability("trucks:edit");
  const id = String(formData.get("id") ?? "");
  const status = z.enum(["AVAILABLE", "MAINTENANCE", "INACTIVE"]).safeParse(formData.get("status"));
  const path = `/trucks/${id}`;
  if (!status.success) flash(path, "error", "Pick a status.");
  const truck = await db.truck.findUnique({ where: { id } });
  if (!truck) flash("/trucks", "error", "Truck not found.");
  const onTrip = await db.job.count({ where: { truckId: id, status: "IN_TRANSIT" } });
  if (onTrip > 0) flash(path, "error", "This truck is on a trip. Deliver or cancel the job first.");
  await db.truck.update({ where: { id }, data: { status: status.data } });
  await audit(me, "truck.status", "Truck", id, `Changed ${truck.plateNumber} from ${truck.status.toLowerCase()} to ${status.data.toLowerCase()}`);
  flash(path, "ok", "Status updated.");
}

const docSchema = z.object({
  truckId: z.string().min(1, "Pick a truck."),
  type: z.enum(["INSURANCE", "ROAD_LICENCE", "INSPECTION", "LATRA_LICENCE", "OTHER"], "Pick a document type."),
  reference: optionalText,
  expiresAt: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the expiry date."),
  cost: intField("Cost", 100_000_000),
});

export async function addDocument(formData: FormData) {
  await requireCapability("maintenance:edit");
  const back = safeReturn(formData.get("returnTo"), "/trucks");
  const parsed = docSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(back, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  const truck = await db.truck.findUnique({ where: { id: d.truckId } });
  if (!truck) flash(back, "error", "Truck not found.");
  await db.$transaction(async (tx) => {
    await tx.truckDocument.create({ data: { truckId: d.truckId, type: d.type, reference: d.reference, expiresAt: parseLocalDate(d.expiresAt)!, cost: d.cost } });
    if (d.cost) {
      await tx.expense.create({
        data: { category: "INSURANCE_LICENCE", amount: d.cost, truckId: d.truckId, description: `${d.type.replace("_", " ").toLowerCase()} renewal${d.reference ? ` (${d.reference})` : ""}` },
      });
    }
  });
  flash(back, "ok", d.cost ? "Document saved and the cost recorded as an expense." : "Document saved.");
}

export async function deleteDocument(formData: FormData) {
  const me = await requireCapability("maintenance:edit");
  const back = safeReturn(formData.get("returnTo"), "/trucks");
  const docId = String(formData.get("id") ?? "");
  const doc = await db.truckDocument.findUnique({ where: { id: docId }, include: { truck: { select: { plateNumber: true } } } });
  const res = await db.truckDocument.deleteMany({ where: { id: docId } });
  if (res.count && doc) await audit(me, "truck.document_delete", "TruckDocument", docId, `Removed ${doc.type.replace("_", " ").toLowerCase()} document from ${doc.truck.plateNumber}`);
  flash(back, res.count ? "ok" : "error", res.count ? "Document removed." : "Document not found.");
}
