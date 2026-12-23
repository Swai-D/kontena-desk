"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/session";
import { flash } from "@/lib/flash";
import { optionalEmail, optionalText } from "@/lib/validation";

export type CustomerFormState = { error?: string; values?: Record<string, string> };

const schema = z.object({
  name: z.string().trim().min(2, "Enter the customer's name.").max(120),
  type: z.enum(["SHIPPING_LINE", "CONTAINER_DEPOT", "CLEARING_AGENT"], "Pick a customer type."),
  contactPerson: optionalText,
  phone: optionalText,
  email: optionalEmail,
  tin: optionalText,
  address: optionalText,
  billingCycle: z.enum(["PER_JOB", "WEEKLY", "MONTHLY"], "Pick a billing cycle."),
  paymentTermsDays: z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}$/.test(v) && Number(v) <= 365, "Payment terms must be between 0 and 365 days.")
    .transform(Number),
});

export async function saveCustomer(_prev: CustomerFormState, formData: FormData): Promise<CustomerFormState> {
  const me = await requireCapability("customers:edit");

  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<
    string,
    string
  >;
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  const id = values.id || null;
  const duplicate = await db.customer.findFirst({
    where: { name: { equals: parsed.data.name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) },
  });
  if (duplicate) return { error: "A customer with this name already exists.", values };

  if (id) {
    const before = await db.customer.findUnique({ where: { id } });
    await db.customer.update({ where: { id }, data: parsed.data });
    const terms = before && before.paymentTermsDays !== parsed.data.paymentTermsDays ? ` (payment terms ${before.paymentTermsDays} → ${parsed.data.paymentTermsDays} days)` : "";
    await audit(me, "customer.edit", "Customer", id, `Edited customer ${parsed.data.name}${terms}`);
    flash("/customers", "ok", `${parsed.data.name} was updated.`);
  }
  const created = await db.customer.create({ data: parsed.data });
  await audit(me, "customer.create", "Customer", created.id, `Added customer ${created.name}`);
  flash("/customers", "ok", `${parsed.data.name} was added.`);
}

export async function setCustomerActive(formData: FormData): Promise<void> {
  const me = await requireCapability("customers:edit");
  const parsed = z.object({ id: z.string(), active: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/customers");

  const customer = await db.customer.findUnique({ where: { id: parsed.data.id } });
  if (!customer) flash("/customers", "error", "Customer not found.");
  const active = parsed.data.active === "true";
  await db.customer.update({ where: { id: customer.id }, data: { isActive: active } });
  await audit(me, "customer.active", "Customer", customer.id, `${active ? "Re-activated" : "Deactivated"} customer ${customer.name}`);
  flash("/customers", "ok", `${customer.name} was ${active ? "re-activated" : "deactivated"}.`);
}
