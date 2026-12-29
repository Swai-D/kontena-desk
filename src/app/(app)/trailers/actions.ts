"use server";

import { z } from "zod";
import { requireCapability } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { flash } from "@/lib/flash";
import { formatTZS } from "@/lib/format";
import { parseLocalDate } from "@/lib/jobs";
import { MONTH, currentMonth } from "@/lib/payroll";
import { optionalText } from "@/lib/validation";

export type TrailerFormState = { error?: string; values?: Record<string, string> };

const wholeNumber = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, `${label} must be a whole number${min > 0 ? ` of at least ${min.toLocaleString("en-US")}` : ""}.`)
    .transform(Number);

const trailerSchema = z.object({
  plateNumber: z.string().trim().min(3, "Enter the trailer's plate number.").max(20).transform((v) => v.toUpperCase().replace(/\s+/g, " ")),
  ownerId: z.string().trim().min(1, "Pick the owner."),
  trailerType: optionalText,
  capacityTons: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= 100), "Capacity must be a number of tons, for example 31.")
    .transform((v) => (v === "" ? null : Number(v))),
  monthlyRent: wholeNumber("Monthly rent", 1, 100_000_000),
  rentFrom: z.string().trim().refine((v) => v === "" || parseLocalDate(v) !== null, "Enter the rent start date or leave it empty.").transform((v) => (v === "" ? null : parseLocalDate(v))),
  notes: optionalText,
});

export async function saveTrailer(_prev: TrailerFormState, formData: FormData): Promise<TrailerFormState> {
  const me = await requireCapability("trailers:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = trailerSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;
  const id = values.id || null;
  const owner = await db.trailerOwner.findUnique({ where: { id: d.ownerId } });
  if (!owner) return { error: "Pick the owner.", values };
  if (!owner.isActive && !id) return { error: "That owner is inactive. Pick another owner or reactivate them.", values };
  const clash = await db.trailer.findFirst({ where: { plateNumber: { equals: d.plateNumber, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (clash) return { error: "A trailer with that plate number already exists.", values };
  const data = { plateNumber: d.plateNumber, ownerId: d.ownerId, trailerType: d.trailerType, capacityTons: d.capacityTons, monthlyRent: d.monthlyRent, rentFrom: d.rentFrom, notes: d.notes };
  if (id) {
    const before = await db.trailer.findUnique({ where: { id } });
    if (!before) return { error: "Trailer not found.", values };
    await db.trailer.update({ where: { id }, data });
    await audit(me, "trailer.edit", "Trailer", id, `Edited trailer ${d.plateNumber}${before.monthlyRent !== d.monthlyRent ? ` (rent ${formatTZS(before.monthlyRent)} to ${formatTZS(d.monthlyRent)} a month)` : ""}`);
    flash(`/trailers/${id}`, "ok", "Trailer updated.");
  }
  const t = await db.trailer.create({ data });
  await audit(me, "trailer.create", "Trailer", t.id, `Added trailer ${t.plateNumber} from ${owner.name} at ${formatTZS(t.monthlyRent)} a month`);
  flash(`/trailers/${t.id}`, "ok", `${t.plateNumber} was added.`);
}

export async function setTrailerStatus(formData: FormData) {
  const me = await requireCapability("trailers:edit");
  const id = String(formData.get("id") ?? "");
  const status = z.enum(["AVAILABLE", "MAINTENANCE", "RETURNED"]).safeParse(formData.get("status"));
  const path = `/trailers/${id}`;
  if (!status.success) flash(path, "error", "Pick a status.");
  const trailer = await db.trailer.findUnique({ where: { id } });
  if (!trailer) flash("/trailers", "error", "Trailer not found.");
  if (await db.job.count({ where: { trailerId: id, status: "IN_TRANSIT" } })) flash(path, "error", "This trailer is on a trip. Deliver or cancel the job first.");
  await db.trailer.update({ where: { id }, data: { status: status.data } });
  await audit(me, "trailer.status", "Trailer", id, `Changed ${trailer!.plateNumber} from ${trailer!.status.toLowerCase()} to ${status.data.toLowerCase()}`);
  flash(path, "ok", "Status updated.");
}

const ownerSchema = z.object({
  name: z.string().trim().min(2, "Enter the owner's name.").max(80),
  phone: optionalText,
  altPhone: optionalText,
  notes: optionalText,
});

export async function saveOwner(_prev: TrailerFormState, formData: FormData): Promise<TrailerFormState> {
  const me = await requireCapability("trailers:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = ownerSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;
  const id = values.id || null;
  const clash = await db.trailerOwner.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (clash) return { error: "An owner with that name already exists.", values };
  if (id) {
    if (!(await db.trailerOwner.findUnique({ where: { id } }))) return { error: "Owner not found.", values };
    await db.trailerOwner.update({ where: { id }, data: d });
    await audit(me, "trailer.owner_edit", "TrailerOwner", id, `Edited trailer owner ${d.name}`);
    flash("/trailers/owners", "ok", "Owner updated.");
  }
  const o = await db.trailerOwner.create({ data: d });
  await audit(me, "trailer.owner_create", "TrailerOwner", o.id, `Added trailer owner ${o.name}`);
  flash("/trailers/owners", "ok", `${o.name} was added.`);
}

export async function setOwnerActive(formData: FormData) {
  const me = await requireCapability("trailers:edit");
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "1";
  const owner = await db.trailerOwner.findUnique({ where: { id } });
  if (!owner) flash("/trailers/owners", "error", "Owner not found.");
  if (!active && (await db.trailer.count({ where: { ownerId: id, status: { not: "RETURNED" } } }))) {
    flash("/trailers/owners", "error", "This owner still has trailers with you. Mark them as returned first.");
  }
  await db.trailerOwner.update({ where: { id }, data: { isActive: active } });
  await audit(me, "trailer.owner_active", "TrailerOwner", id, `${active ? "Reactivated" : "Deactivated"} trailer owner ${owner!.name}`);
  flash("/trailers/owners", "ok", active ? "Owner reactivated." : "Owner deactivated.");
}

const rentSchema = z.object({
  trailerId: z.string().min(1),
  month: z.string().regex(MONTH, "Pick the month."),
  amount: wholeNumber("Amount", 1, 100_000_000),
  method: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CHEQUE"], "Pick how it was paid."),
  reference: optionalText,
});

export async function recordRent(formData: FormData) {
  const me = await requireCapability("expenses:edit");
  const parsed = rentSchema.safeParse(Object.fromEntries(formData));
  const back = `/trailers/${String(formData.get("trailerId") ?? "")}`;
  if (!parsed.success) flash(back, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  if (d.month > currentMonth()) flash(back, "error", "You can only record rent for this month or an earlier month.");
  const trailer = await db.trailer.findUnique({ where: { id: d.trailerId }, include: { owner: { select: { name: true } } } });
  if (!trailer) flash("/trailers", "error", "Trailer not found.");
  if (await db.trailerRentPayment.findUnique({ where: { trailerId_month: { trailerId: d.trailerId, month: d.month } } })) {
    flash(back, "error", `Rent for ${d.month} is already recorded for this trailer.`);
  }
  await db.$transaction(async (tx) => {
    const payment = await tx.trailerRentPayment.create({ data: { trailerId: d.trailerId, month: d.month, amount: d.amount } });
    await tx.expense.create({
      data: {
        category: "TRAILER_RENT",
        amount: d.amount,
        paymentMethod: d.method,
        receiptRef: d.reference,
        description: `Trailer rent ${trailer!.plateNumber} for ${d.month} (${trailer!.owner.name})`,
        rentPaymentId: payment.id,
      },
    });
  });
  await audit(me, "trailer.rent_paid", "Trailer", d.trailerId, `Recorded ${formatTZS(d.amount)} rent for ${trailer!.plateNumber}, ${d.month}, owner ${trailer!.owner.name}`);
  flash(back, "ok", "Rent recorded and added to expenses.");
}

export async function undoRent(formData: FormData) {
  const me = await requireCapability("expenses:delete");
  const id = String(formData.get("id") ?? "");
  const payment = await db.trailerRentPayment.findUnique({ where: { id }, include: { trailer: { select: { id: true, plateNumber: true } } } });
  if (!payment) flash("/trailers", "error", "That rent payment was not found.");
  const back = `/trailers/${payment!.trailer.id}`;
  await db.$transaction(async (tx) => {
    await tx.expense.deleteMany({ where: { rentPaymentId: id } });
    await tx.trailerRentPayment.delete({ where: { id } });
  });
  await audit(me, "trailer.rent_undo", "Trailer", payment!.trailer.id, `Undid ${formatTZS(payment!.amount)} rent for ${payment!.trailer.plateNumber}, ${payment!.month}`);
  flash(back, "ok", "Rent payment undone and the expense removed.");
}
