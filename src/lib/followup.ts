import { formatTZS } from "@/lib/format";

// Plain code, safe for server and browser.

export type Lang = "en" | "sw";
export type Bucket = "current" | "d1_30" | "d31_60" | "d61_90" | "d90";

export const bucketLabels: Record<Bucket, string> = { current: "Not yet due", d1_30: "1–30 days late", d31_60: "31–60 days late", d61_90: "61–90 days late", d90: "Over 90 days late" };
export const buckets: Bucket[] = ["current", "d1_30", "d31_60", "d61_90", "d90"];

export function bucketOf(daysOverdue: number): Bucket {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "d1_30";
  if (daysOverdue <= 60) return "d31_60";
  if (daysOverdue <= 90) return "d61_90";
  return "d90";
}

export type ReminderInvoice = { number: string; balance: number; daysOverdue: number };

/** The WhatsApp text for a payment reminder. Lists up to 5 invoices, then "and N more". */
export function reminderMessage(lang: Lang, o: { customerName: string; sender: string; invoices: ReminderInvoice[] }): string {
  const list = [...o.invoices].sort((a, b) => b.daysOverdue - a.daysOverdue);
  const total = list.reduce((n, i) => n + i.balance, 0);
  const shown = list.slice(0, 5);
  const more = list.length - shown.length;
  if (lang === "sw") {
    const lines = shown.map((i) => `• ${i.number}: ${formatTZS(i.balance)} (siku ${i.daysOverdue} zimepita)`);
    if (more > 0) lines.push(`• na ankara nyingine ${more}`);
    return [
      `Habari ${o.customerName},`,
      `Huu ni ukumbusho wa kirafiki kutoka kwa ${o.sender}. Una ankara ${list.length} ambazo muda wake wa malipo umepita, jumla ${formatTZS(total)}:`,
      ...lines,
      "Tafadhali tufahamishe tarehe ambayo malipo yatafanyika. Kama tayari mmelipa, tafadhali tutumie uthibitisho wa malipo. Asante.",
    ].join("\n");
  }
  const lines = shown.map((i) => `• ${i.number}: ${formatTZS(i.balance)} (${i.daysOverdue} day${i.daysOverdue === 1 ? "" : "s"} overdue)`);
  if (more > 0) lines.push(`• and ${more} more invoice${more === 1 ? "" : "s"}`);
  return [
    `Hello ${o.customerName},`,
    `This is a friendly reminder from ${o.sender}. You have ${list.length} overdue invoice${list.length === 1 ? "" : "s"} totalling ${formatTZS(total)}:`,
    ...lines,
    "Please let us know the date when payment will be made. If you have already paid, please send us the payment confirmation. Thank you.",
  ].join("\n");
}

/** A short balance message to go with a statement. */
export function statementMessage(lang: Lang, o: { customerName: string; sender: string; balance: number; asOf: string }): string {
  return lang === "sw"
    ? `Habari ${o.customerName}, hii ni taarifa ya akaunti yako kutoka kwa ${o.sender}. Salio hadi ${o.asOf} ni ${formatTZS(o.balance)}. Tafadhali tuambie kama kuna tofauti. Asante.`
    : `Hello ${o.customerName}, this is your account statement from ${o.sender}. The balance as of ${o.asOf} is ${formatTZS(o.balance)}. Please tell us if anything looks different from your records. Thank you.`;
}
