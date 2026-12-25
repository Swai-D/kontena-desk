"use server";

import { z } from "zod";
import { audit } from "@/lib/audit";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { flash } from "@/lib/flash";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import { openInvoices } from "@/lib/receivables";

const PAGE = "/receivables";
const schema = z.object({
  customerId: z.string().min(1),
  channel: z.enum(["WHATSAPP", "CALL", "VISIT", "OTHER"], "Pick how you followed up."),
  note: z.string().trim().max(300, "The note is too long (300 characters at most).").optional(),
  promisedDate: z.string().trim().optional(),
});

/** Records that someone followed up on overdue money, and any date the customer promised to pay. */
export async function logReminder(formData: FormData): Promise<void> {
  const me = await requireCapability("invoices:edit");
  const p = schema.safeParse(Object.fromEntries(formData));
  if (!p.success) flash(PAGE, "error", p.error.issues[0].message);
  const { customerId, channel, note, promisedDate } = p.data;

  // The amount comes from the database, never from the form.
  const overdue = (await openInvoices(customerId)).filter((i) => i.daysOverdue > 0);
  if (!overdue.length) flash(PAGE, "error", "That customer has nothing overdue any more.");
  let promised: Date | null = null;
  if (promisedDate) {
    promised = parseLocalDate(promisedDate);
    const today = todayInputValue();
    const max = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
    if (!promised || promisedDate < today) flash(PAGE, "error", "The promised date cannot be in the past.");
    if (promisedDate > max) flash(PAGE, "error", "The promised date is too far away (120 days at most).");
  }
  const amount = overdue.reduce((n, i) => n + i.balance, 0);
  await db.paymentReminder.create({ data: { customerId, userId: me.id, channel, note: note || null, promisedDate: promised, amountOverdue: amount } });
  await audit(me, "invoice.reminder", "Customer", customerId, `Logged a ${channel.toLowerCase()} follow-up for ${overdue[0].customerName} (${formatTZS(amount)} overdue)${promisedDate ? `, promised ${promisedDate}` : ""}.`);
  flash(PAGE, "ok", `Follow-up saved for ${overdue[0].customerName}.`);
}
