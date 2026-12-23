import { EmptyState } from "@/components/ui/EmptyState";
import { Metric } from "@/components/ui/Metric";
import Link from "next/link";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payments" };
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const card = "bg-white border border-border-color rounded-md p-4";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAccess("/payments");
  const sp = await searchParams;
  const today = todayInputValue();
  const from = sp.from ?? `${today.slice(0, 8)}01`;
  const to = sp.to ?? today;
  const f = parseLocalDate(from);
  const t = parseLocalDate(to);
  const where = { invoice: { status: { not: "VOID" as const } }, reversedAt: null, ...(f || t ? { paidAt: { ...(f ? { gte: f } : {}), ...(t ? { lt: new Date(t.getTime() + 86_400_000) } : {}) } } : {}) };
  const [rows, sum, byMethod] = await Promise.all([
    db.payment.findMany({ where, include: { invoice: { include: { customer: true } } }, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], take: 200 }),
    db.payment.aggregate({ where, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["method"], where, _sum: { amount: true } }),
  ]);
  return (
    <>
      <PageHeader title="Payments" subtitle="Money received from customers" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Metric label="Received in this period" value={<>{formatTZS(sum._sum.amount ?? 0)}</>} icon="money" tone="success" />
        <div className={card}><div className="text-xs text-default mb-1">By method</div>{byMethod.length === 0 ? <span className="text-xs text-default">Nothing received.</span> : byMethod.map((m) => <div key={m.method} className="text-xs text-title flex justify-between"><span>{enumLabel(m.method)}</span><span>{formatTZS(m._sum.amount ?? 0)}</span></div>)}</div>
      </div>
      <div className={card}>
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <input name="from" type="date" defaultValue={from} aria-label="From date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <input name="to" type="date" defaultValue={to} aria-label="To date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Filter</button>
          <Link href="/payments" className="text-xs text-default">This month</Link>
        </form>
        {rows.length === 0 ? <EmptyState icon="money">No payments in this period.</EmptyState> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>Invoice</th><th className={th}>Method</th><th className={th}>Amount</th><th className={th}>Receipt</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id} className="border-b border-border-color last:border-0">
                <td className="py-2.5 px-2 text-xs text-default">{formatDate(p.paidAt)}</td>
                <td className="py-2.5 px-2 text-xs text-title">{p.invoice.customer.name}</td>
                <td className="py-2.5 px-2 text-xs"><Link href={`/invoices/${p.invoiceId}`} className="text-primary">{p.invoice.number}</Link></td>
                <td className="py-2.5 px-2 text-xs text-default">{enumLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}</td>
                <td className="py-2.5 px-2 text-xs text-title">{formatTZS(p.amount)}</td>
                <td className="py-2.5 px-2 text-xs"><Link href={`/payments/${p.id}/receipt`} className="text-primary">Receipt</Link></td>
              </tr>))}</tbody>
          </table></div>
        )}
        {rows.length === 200 ? <p className="text-xs text-default mt-3 mb-0">Showing the latest 200. Narrow the dates to see others.</p> : null}
      </div>
    </>
  );
}
