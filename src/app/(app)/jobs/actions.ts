"use server";

import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { flash } from "@/lib/flash";
import { audit, jobLabel } from "@/lib/audit";
import { formatTZS } from "@/lib/format";
import { deliverTrip, releaseTruck, startTrip } from "@/lib/job-flow";
import { assignmentProblem, nextJobNumber, parseLocalDate } from "@/lib/jobs";
import { findRate } from "@/lib/rates";
import { optionalText, tzsAmount } from "@/lib/validation";

export type JobFormState = { error?: string; values?: Record<string, string> };

const idField = (msg: string) => z.string().trim().min(1, msg);

const createSchema = z.object({
  customerId: idField("Pick a customer."),
  pickupId: idField("Pick a pickup location."),
  dropoffId: idField("Pick a drop-off location."),
  containerSize: z.enum(["FT20", "FT40"], "Pick a container size."),
  scheduledDate: z.string().trim().refine((v) => parseLocalDate(v) !== null, "Pick the job date."),
  containerNumber: optionalText,
  reference: optionalText,
  notes: optionalText,
  truckId: z.string().trim().optional(),
  driverId: z.string().trim().optional(),
  trailerId: z.string().trim().optional(),
  priceOverride: z.string().trim().optional(),
});

export async function createJob(_prev: JobFormState, formData: FormData): Promise<JobFormState> {
  const user = await requireCapability("jobs:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = createSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;

  if (d.pickupId === d.dropoffId) return { error: "Pickup and drop-off must be different places.", values };
  const [customer, pickup, dropoff] = await Promise.all([
    db.customer.findUnique({ where: { id: d.customerId } }),
    db.location.findUnique({ where: { id: d.pickupId } }),
    db.location.findUnique({ where: { id: d.dropoffId } }),
  ]);
  if (!customer?.isActive) return { error: "Pick an active customer.", values };
  if (!pickup?.isActive || !dropoff?.isActive) return { error: "Pick active locations.", values };

  const hasTruck = !!d.truckId;
  const hasDriver = !!d.driverId;
  if (hasTruck !== hasDriver) return { error: "Pick both a truck and a driver, or leave both empty.", values };
  if (d.trailerId && !hasTruck) return { error: "Pick a truck and a driver to go with the trailer, or leave the trailer empty.", values };
  let driverTripPay = 0;
  if (hasTruck && hasDriver) {
    const problem = await assignmentProblem(d.truckId!, d.driverId!, d.trailerId || null);
    if (problem) return { error: problem, values };
    driverTripPay = (await db.employee.findUniqueOrThrow({ where: { id: d.driverId! } })).perTripPay;
  }

  const rate = await findRate({ fromId: d.pickupId, toId: d.dropoffId, containerSize: d.containerSize, customerId: d.customerId });
  let price = rate?.price ?? 0;
  if (d.priceOverride) {
    if (!can(user.role, "jobs:price")) return { error: "Only an owner or manager can change the price.", values };
    const p = tzsAmount.safeParse(d.priceOverride);
    if (!p.success) return { error: p.error.issues[0].message, values };
    price = p.data;
  } else if (!rate) {
    return {
      error: "There is no rate for this route and size. Add it under Rates, or ask an owner or manager to enter a price.",
      values,
    };
  }

  let created: { id: string; jobNumber: string } | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    try {
      created = await db.job.create({
        data: {
          jobNumber: await nextJobNumber(attempt),
          customerId: d.customerId,
          pickupId: d.pickupId,
          dropoffId: d.dropoffId,
          containerSize: d.containerSize,
          containerNumber: d.containerNumber?.toUpperCase() ?? null,
          reference: d.reference,
          notes: d.notes,
          scheduledAt: parseLocalDate(d.scheduledDate)!,
          price,
          truckId: hasTruck ? d.truckId : null,
          trailerId: hasTruck && d.trailerId ? d.trailerId : null,
          driverId: hasDriver ? d.driverId : null,
          driverTripPay,
          status: hasTruck ? "ASSIGNED" : "PENDING",
        },
        select: { id: true, jobNumber: true },
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  if (!created) return { error: "Could not number the job. Please try again.", values };
  await audit(
    user,
    d.priceOverride ? "job.price_override" : "job.create",
    "Job",
    created.id,
    d.priceOverride
      ? `Created ${created.jobNumber} for ${customer.name} with a typed price of ${formatTZS(price)}${rate ? ` (rate card says ${formatTZS(rate.price)})` : " (no rate card entry)"}`
      : `Created ${created.jobNumber} for ${customer.name} at ${formatTZS(price)}`,
  );
  flash(`/jobs/${created.id}`, "ok", `${created.jobNumber} was created.`);
}

const idSchema = z.object({ id: z.string().min(1) });

export async function assignJob(formData: FormData) {
  const me = await requireCapability("jobs:edit");
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) flash("/jobs", "error", "Something went wrong.");
  const path = `/jobs/${parsed.data.id}`;
  const truckId = String(formData.get("truckId") ?? "");
  const driverId = String(formData.get("driverId") ?? "");
  const trailerId = String(formData.get("trailerId") ?? "") || null;
  if (!truckId || !driverId) flash(path, "error", "Pick a truck and a driver.");

  const problem = await assignmentProblem(truckId, driverId, trailerId, parsed.data.id);
  if (problem) flash(path, "error", problem);
  const driver = await db.employee.findUniqueOrThrow({ where: { id: driverId } });
  const res = await db.job.updateMany({
    where: { id: parsed.data.id, status: { in: ["PENDING", "ASSIGNED"] } },
    data: { truckId, trailerId, driverId, driverTripPay: driver.perTripPay, status: "ASSIGNED" },
  });
  if (res.count === 0) flash(path, "error", "This job can no longer be assigned.");
  await audit(me, "job.assign", "Job", parsed.data.id, `Assigned ${await jobLabel(parsed.data.id)} to ${driver.fullName}`);
  flash(path, "ok", trailerId ? "Truck, trailer and driver assigned." : "Truck and driver assigned.");
}

export async function startJob(formData: FormData) {
  const me = await requireCapability("jobs:edit");
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) flash("/jobs", "error", "Something went wrong.");
  const path = `/jobs/${parsed.data.id}`;
  const problem = await startTrip(parsed.data.id);
  if (problem) flash(path, "error", problem);
  await audit(me, "job.start", "Job", parsed.data.id, `Started ${await jobLabel(parsed.data.id)}`);
  flash(path, "ok", "Trip started.");
}

export async function deliverJob(formData: FormData) {
  const me = await requireCapability("jobs:edit");
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) flash("/jobs", "error", "Something went wrong.");
  const path = `/jobs/${parsed.data.id}`;
  const problem = await deliverTrip(parsed.data.id);
  if (problem) flash(path, "error", problem);
  await audit(me, "job.deliver", "Job", parsed.data.id, `Marked ${await jobLabel(parsed.data.id)} delivered`);
  flash(path, "ok", "Marked as delivered.");
}

export async function cancelJob(formData: FormData) {
  const me = await requireCapability("jobs:edit");
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) flash("/jobs", "error", "Something went wrong.");
  const path = `/jobs/${parsed.data.id}`;
  const job = await db.job.findUnique({ where: { id: parsed.data.id } });
  if (!job) flash("/jobs", "error", "Job not found.");
  const res = await db.job.updateMany({ where: { id: job!.id, status: { in: ["PENDING", "ASSIGNED", "IN_TRANSIT"] } }, data: { status: "CANCELLED" } });
  if (res.count === 0) flash(path, "error", "This job can no longer be cancelled.");
  await releaseTruck(job!.truckId);
  await audit(me, "job.cancel", "Job", job!.id, `Cancelled ${job!.jobNumber} (was ${job!.status.toLowerCase().replace("_", " ")})`);
  flash(path, "ok", "Job cancelled.");
}

const detailsSchema = z.object({
  id: z.string().min(1),
  containerNumber: optionalText,
  reference: optionalText,
  notes: optionalText,
  extraCharges: z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 100_000_000), "Extra charges must be whole shillings (or empty).")
    .transform((v) => (v === "" ? 0 : Number(v))),
});

export async function updateJobDetails(formData: FormData) {
  const user = await requireCapability("jobs:edit");
  const parsed = detailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash("/jobs", "error", parsed.error.issues[0].message);
  const d = parsed.data;
  const path = `/jobs/${d.id}`;
  const job = await db.job.findUnique({ where: { id: d.id } });
  if (!job) flash("/jobs", "error", "Job not found.");
  if (job!.status === "CANCELLED") flash(path, "error", "A cancelled job cannot be edited.");
  // Extra charges (waiting time, penalties) change what the customer pays, so only price editors set them.
  const extra = can(user.role, "jobs:price") ? d.extraCharges : job!.extraCharges;
  await db.job.update({
    where: { id: d.id },
    data: { containerNumber: d.containerNumber?.toUpperCase() ?? null, reference: d.reference, notes: d.notes, extraCharges: extra },
  });
  if (extra !== job!.extraCharges) {
    await audit(user, "job.extra_charges", "Job", job!.id, `Changed extra charges on ${job!.jobNumber} from ${formatTZS(job!.extraCharges)} to ${formatTZS(extra)}`);
  }
  flash(path, "ok", "Details saved.");
}
