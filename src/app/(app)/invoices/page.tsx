import { EmptyState } from "@/components/ui/EmptyState";
import { Metric } from "@/components/ui/Metric";
import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { daysUntil, enumLabel, formatDate, formatTZS } from "@/lib/format";
import { effectiveStatus } from "@/lib/invoice-status";
import { creditByInvoice, paidByInvoice } from "@/lib/invoices";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices" };

const statuses = ["DRAFT", "SENT", "PARTIAL", "PAID", "VOID", "CREDITED"] as const;
const tone: Record<string, Tone> = { DRAFT: "gray", SENT: "info", PARTIAL: "warning", PAID: "success", VOID: "gray", CREDITED: "primary", OVERDUE: "danger" };
const PAGE_SIZE = 25;
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const card = "bg-white border border-border-color rounded-md p-4";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string; customerId?: string; page?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/invoices");
  const sp = await searchParams;
  const status = sp.status ?? "";
  const customerId = sp.customerId ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const overdueOnly = status === "OVERDUE";
  const where: Prisma.InvoiceWhereInput = {
    ...(overdueOnly ? { status: { in: ["SENT", "PARTIAL"] }, dueDate: { lt: new Date() } } : (statuses as readonly string[]).includes(status) ? { status: status as (typeof statuses)[number] } : {}),
    ...(customerId ? { customerId } : {}),
  };
  const open = { status: { in: ["SENT", "PARTIAL"] as ("SENT" | "PARTIAL")[] } };
  const [rows, total, customers, openInv] = await Promise.all([
    db.invoice.findMany({ where, include: { customer: true }, orderBy: [{ issueDate: "desc" }, { number: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.invoice.count({ where }),
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.invoice.findMany({ where: open, select: { id: true, total: true, dueDate: true } }),
  ]);
  const ids = [...rows.map((r) => r.id), ...openInv.map((r) => r.id)];
  const [paid, credited] = await Promise.all([paidByInvoice(ids), creditByInvoice(ids)]);
  const settled = (id: string) => (paid.get(id) ?? 0) + (credited.get(id) ?? 0);
  const outstanding = openInv.reduce((n, i) => n + i.total - settled(i.id), 0);
  const overdue = openInv.filter((i) => daysUntil(i.dueDate) < 0).reduce((n, i) => n + i.total - settled(i.id), 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => `/invoices?${new URLSearchParams({ status, customerId, page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Invoices"
        subtitle="Bill customers for delivered jobs and track what they owe"
        actions={can(user.role, "invoices:edit") ? <Link href="/invoices/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1"><i className="icon-plus" /> New invoice</Link> : null}
      />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Metric label="Outstanding (sent and part-paid)" value={<>{formatTZS(outstanding)}</>} icon="hourglass" tone="warning" />
        <Metric label="Of which overdue" value={<>{formatTZS(overdue)}</>} icon="warning-circle" tone="danger" alert={Boolean(overdue)} />
      </div>
      <div className={card}>
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <select name="status" defaultValue={status} aria-label="Status" className={inputClass} style={{ maxWidth: "11rem" }}>
            <option value="">All statuses</option>
            {[...statuses, "OVERDUE"].map((s) => <option key={s} value={s}>{enumLabel(s)}</option>)}
          </select>
          <select name="customerId" defaultValue={customerId} aria-label="Customer" className={inputClass} style={{ maxWidth: "14rem" }}>
            <option value="">All customers</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Filter</button>
          {status || customerId ? <Link href="/invoices" className="text-xs text-default">Clear</Link> : null}
        </form>
        {rows.length === 0 ? <EmptyState icon="receipt">{status || customerId ? "No invoices match that filter." : "No invoices yet."}</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Invoice</th><th className={th}>Customer</th><th className={th}>Issued</th><th className={th}>Due</th><th className={th}>Total</th><th className={th}>Balance</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const eff = effectiveStatus(r.status, r.dueDate);
                  const bal = r.status === "VOID" ? 0 : r.total - settled(r.id);
                  return (
                    <tr key={r.id} className="border-b border-border-color last:border-0">
                      <td className="py-2.5 px-2 text-xs"><Link href={`/invoices/${r.id}`} className="font-semibold text-primary">{r.number}</Link></td>
                      <td className="py-2.5 px-2 text-xs text-title">{r.customer.name}</td>
                      <td className="py-2.5 px-2 text-xs text-default">{formatDate(r.issueDate)}</td>
                      <td className="py-2.5 px-2 text-xs text-default">{formatDate(r.dueDate)}</td>
                      <td className="py-2.5 px-2 text-xs text-title">{formatTZS(r.total)}</td>
                      <td className="py-2.5 px-2 text-xs text-title">{formatTZS(bal)}</td>
                      <td className="py-2.5 px-2"><StatusBadge tone={tone[eff]}>{enumLabel(eff)}</StatusBadge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 ? (
          <div className="flex items-center justify-between mt-3 text-xs text-default">
            <span>{total} invoices · page {page} of {pages}</span>
            <span className="flex gap-2">
              {page > 1 ? <Link href={link(page - 1)} className="btn-sm bg-white border border-border-color text-gray-900">Previous</Link> : null}
              {page < pages ? <Link href={link(page + 1)} className="btn-sm bg-white border border-border-color text-gray-900">Next</Link> : null}
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}
