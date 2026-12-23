"use server";

import { z } from "zod";
import { requireCapability } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { optionalText } from "@/lib/validation";

export type ItemFormState = { error?: string; values?: Record<string, string> };

const whole = (label: string, max: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ?? "").replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= max), `${label} must be a whole number.`)
    .transform((v) => (v === "" ? 0 : Number(v)));

const itemSchema = z.object({
  name: z.string().trim().min(2, "Enter the item name.").max(120),
  sku: optionalText,
  category: z.enum(["TYRE", "OIL_LUBRICANT", "SPARE_PART", "TOOL", "OTHER"], "Pick a category."),
  unit: z.string().trim().min(1, "Enter the unit, e.g. pcs or litres.").max(20),
  reorderLevel: whole("Reorder level", 1_000_000),
  unitCost: whole("Unit cost", 100_000_000),
  openingQuantity: whole("Opening quantity", 1_000_000),
  location: optionalText,
});

export async function saveItem(_prev: ItemFormState, formData: FormData): Promise<ItemFormState> {
  const me = await requireCapability("inventory:edit");
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const parsed = itemSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const d = parsed.data;
  const id = values.id || null;
  const nameClash = await db.inventoryItem.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (nameClash) return { error: "An item with that name already exists.", values };
  if (d.sku) {
    const skuClash = await db.inventoryItem.findFirst({ where: { sku: { equals: d.sku, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
    if (skuClash) return { error: "That code (SKU) is already used by another item.", values };
  }
  const data = { name: d.name, sku: d.sku, category: d.category, unit: d.unit, reorderLevel: d.reorderLevel, unitCost: d.unitCost, location: d.location };
  if (id) {
    const before = await db.inventoryItem.findUnique({ where: { id } });
    if (!before) return { error: "Item not found.", values };
    await db.inventoryItem.update({ where: { id }, data });
    await audit(me, "inventory.item", "InventoryItem", id, `Edited item ${d.name}${before.unitCost !== d.unitCost ? ` (unit cost ${formatTZS(before.unitCost)} → ${formatTZS(d.unitCost)})` : ""}`);
    flash(`/inventory/${id}`, "ok", "Item updated.");
  }
  const item = await db.$transaction(async (tx) => {
    const created = await tx.inventoryItem.create({ data: { ...data, quantity: d.openingQuantity } });
    if (d.openingQuantity > 0) {
      await tx.stockMovement.create({ data: { itemId: created.id, type: "ADJUSTMENT", quantity: d.openingQuantity, unitCost: d.unitCost || null, notes: "Opening stock" } });
    }
    return created;
  });
  await audit(me, "inventory.item", "InventoryItem", item.id, `Added item ${item.name} with ${d.openingQuantity} ${item.unit} in stock`);
  flash(`/inventory/${item.id}`, "ok", `${item.name} was added.`);
}

export async function setItemActive(formData: FormData) {
  await requireCapability("inventory:edit");
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  const res = await db.inventoryItem.updateMany({ where: { id }, data: { isActive: active } });
  flash(res.count ? `/inventory/${id}` : "/inventory", res.count ? "ok" : "error", res.count ? (active ? "Item re-activated." : "Item deactivated.") : "Item not found.");
}

const moveSchema = z.object({
  itemId: z.string().min(1),
  type: z.enum(["IN", "OUT", "ADJUSTMENT"]),
  quantity: z.string().trim().transform((v) => v.replace(/[,\s]/g, "")).refine((v) => /^-?\d+$/.test(v) && Math.abs(Number(v)) <= 1_000_000 && Number(v) !== 0, "Enter a whole quantity (not 0)."),
  unitCost: whole("Unit cost", 100_000_000),
  truckId: z.string().trim().optional(),
  reference: optionalText,
  notes: optionalText,
  date: z.string().refine((v) => parseLocalDate(v) !== null, "Enter the date."),
  recordExpense: z.string().optional(),
});

export async function moveStock(formData: FormData) {
  const me = await requireCapability("inventory:edit");
  const id = String(formData.get("itemId") ?? "");
  const path = `/inventory/${id}`;
  const parsed = moveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(path, "error", parsed.error.issues[0].message);
  const d = parsed.data;
  const qty = Number(d.quantity);
  if (d.type !== "ADJUSTMENT" && qty < 0) flash(path, "error", "Quantity must be more than 0. Use Adjust to correct a count.");
  if (d.date > todayInputValue()) flash(path, "error", "The date cannot be in the future.");
  if (d.type === "OUT" && d.truckId && !(await db.truck.findUnique({ where: { id: d.truckId } }))) flash(path, "error", "Truck not found.");
  if (d.type === "IN" && qty * d.unitCost > 100_000_000) flash(path, "error", "That purchase total looks too high. Check the quantity and unit cost.");
  const delta = d.type === "OUT" ? -qty : qty;

  const err = await db.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findUnique({ where: { id: d.itemId } });
    if (!item) return "Item not found.";
    if (!item.isActive) return "This item is deactivated. Re-activate it first.";
    // The guard in the WHERE makes sure two people can't take the same stock twice.
    const res = await tx.inventoryItem.updateMany({
      where: { id: d.itemId, ...(delta < 0 ? { quantity: { gte: -delta } } : {}) },
      data: { quantity: { increment: delta }, ...(d.type === "IN" && d.unitCost > 0 ? { unitCost: d.unitCost } : {}) },
    });
    if (res.count === 0) return `Not enough stock: only ${item.quantity} ${item.unit} on hand.`;
    await tx.stockMovement.create({
      data: {
        itemId: d.itemId, type: d.type, quantity: delta, unitCost: d.unitCost || (d.type === "OUT" ? item.unitCost : null),
        truckId: d.type === "OUT" ? d.truckId || null : null, reference: d.reference, notes: d.notes, date: parseLocalDate(d.date)!,
      },
    });
    if (d.type === "IN" && d.unitCost > 0 && d.recordExpense === "on") {
      await tx.expense.create({
        data: {
          category: item.category === "TYRE" ? "TYRES" : item.category === "OTHER" ? "OTHER" : "REPAIRS",
          amount: qty * d.unitCost, date: parseLocalDate(d.date)!, description: `Stock purchase: ${qty} ${item.unit} ${item.name}`, receiptRef: d.reference,
        },
      });
    }
    return null;
  });
  if (!err) {
    const item = await db.inventoryItem.findUnique({ where: { id: d.itemId }, select: { name: true, unit: true } });
    const what = d.type === "IN" ? "Received" : d.type === "OUT" ? "Issued" : "Adjusted by";
    await audit(me, "inventory.stock", "InventoryItem", d.itemId, `${what} ${Math.abs(qty)} ${item?.unit ?? ""} of ${item?.name ?? "an item"}${d.type === "ADJUSTMENT" && qty < 0 ? " (reduced)" : ""}${d.notes ? ` — ${d.notes}` : ""}`.replace(/\s+/g, " "));
  }
  flash(path, err ? "error" : "ok", err ?? (d.type === "IN" ? "Stock received." : d.type === "OUT" ? "Stock issued." : "Stock adjusted."));
}
