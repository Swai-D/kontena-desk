import { daysUntil } from "@/lib/format";

/** SENT and part-paid invoices past their due date are shown as overdue. */
export function effectiveStatus(status: string, dueDate: Date): string {
  return (status === "SENT" || status === "PARTIAL") && daysUntil(dueDate) < 0 ? "OVERDUE" : status;
}
