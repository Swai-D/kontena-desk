"use server";

import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { requireCapability } from "@/lib/auth/session";
import { flash } from "@/lib/flash";
import { tzsAmount } from "@/lib/validation";
import type { ContainerSize } from "@/generated/prisma/client";

const PAGE = "/rates";
const sizeLabel = (s: ContainerSize) => (s === "FT20" ? "20ft" : "40ft");

/** An active rate for the same route, size and customer (or both "standard") already exists. */
function findConflict(r: { fromId: string; toId: string; containerSize: ContainerSize; customerId: string | null }, excludeId?: string) {
  return db.routeRate.findFirst({
    where: {
      fromId: r.fromId,
      toId: r.toId,
      containerSize: r.containerSize,
      customerId: r.customerId,
      isActive: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export async function addRates(formData: FormData): Promise<void> {
  const me = await requireCapability("rates:edit");
  const parsed = z
    .object({
      fromId: z.string().min(1, "Pick where the container is collected."),
      toId: z.string().min(1, "Pick where it is delivered."),
      customerId: z.preprocess(blankToUndefined, z.string().optional()),
      price20: z.preprocess(blankToUndefined, tzsAmount.optional()),
      price40: z.preprocess(blankToUndefined, tzsAmount.optional()),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(PAGE, "error", parsed.error.issues[0].message);

  const { fromId, toId, customerId = null, price20, price40 } = parsed.data;
  if (fromId === toId) flash(PAGE, "error", "Pick two different locations.");
  if (price20 === undefined && price40 === undefined) flash(PAGE, "error", "Enter a price for 20ft, 40ft or both.");

  const [from, to] = await Promise.all([
    db.location.findFirst({ where: { id: fromId, isActive: true } }),
    db.location.findFirst({ where: { id: toId, isActive: true } }),
  ]);
  if (!from || !to) flash(PAGE, "error", "Pick active locations.");
  if (customerId && !(await db.customer.findUnique({ where: { id: customerId } }))) flash(PAGE, "error", "Customer not found.");

  const wanted: { containerSize: ContainerSize; price: number }[] = [];
  if (price20 !== undefined) wanted.push({ containerSize: "FT20", price: price20 });
  if (price40 !== undefined) wanted.push({ containerSize: "FT40", price: price40 });

  // Check everything first so nothing is half-saved.
  for (const w of wanted) {
    if (await findConflict({ fromId, toId, containerSize: w.containerSize, customerId })) {
      flash(PAGE, "error", `A ${sizeLabel(w.containerSize)} ${customerId ? "customer" : "standard"} rate for ${from.name} → ${to.name} already exists. Edit that one instead.`);
    }
  }
  await db.routeRate.createMany({ data: wanted.map((w) => ({ fromId, toId, customerId, ...w })) });
  await audit(me, "rate.create", "RouteRate", null, `Added ${customerId ? "customer" : "standard"} rate ${from.name} → ${to.name}: ${wanted.map((w) => `${sizeLabel(w.containerSize)} ${formatTZS(w.price)}`).join(", ")}`);
  flash(PAGE, "ok", `Rate added for ${from.name} → ${to.name}.`);
}

export async function updateRatePrice(formData: FormData): Promise<void> {
  const me = await requireCapability("rates:edit");
  const parsed = z.object({ id: z.string(), price: tzsAmount }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(PAGE, "error", parsed.error.issues[0].message);
  const rate = await db.routeRate.findUnique({ where: { id: parsed.data.id }, include: { from: true, to: true } });
  if (!rate) flash(PAGE, "error", "Rate not found.");
  // New jobs use the new price; jobs already created keep the price they were booked at.
  await db.routeRate.update({ where: { id: rate.id }, data: { price: parsed.data.price, effectiveFrom: new Date() } });
  await audit(me, "rate.price", "RouteRate", rate.id, `Changed rate ${rate.from.name} → ${rate.to.name} (${sizeLabel(rate.containerSize)}) from ${formatTZS(rate.price)} to ${formatTZS(parsed.data.price)}`);
  flash(PAGE, "ok", "Price updated. Existing jobs keep the price they were booked at.");
}

export async function setRateActive(formData: FormData): Promise<void> {
  const me = await requireCapability("rates:edit");
  const parsed = z.object({ id: z.string(), active: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(PAGE, "error", "Something went wrong.");
  const rate = await db.routeRate.findUnique({ where: { id: parsed.data.id }, include: { from: true, to: true } });
  if (!rate) flash(PAGE, "error", "Rate not found.");
  const active = parsed.data.active === "true";
  if (active && (await findConflict(rate, rate.id))) {
    flash(PAGE, "error", "Another active rate already covers this route and size. Deactivate it first.");
  }
  await db.routeRate.update({ where: { id: rate.id }, data: { isActive: active } });
  await audit(me, "rate.active", "RouteRate", rate.id, `${active ? "Re-activated" : "Deactivated"} rate ${rate.from.name} → ${rate.to.name} (${sizeLabel(rate.containerSize)})`);
  flash(PAGE, "ok", `Rate for ${rate.from.name} → ${rate.to.name} was ${active ? "re-activated" : "deactivated"}.`);
}
