import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrintButton } from "@/components/ui/PrintButton";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { bucketLabels, bucketOf, buckets, statementMessage, type Bucket } from "@/lib/followup";
import { todayInputValue } from "@/lib/jobs";
import { openInvoices, statementData } from "@/lib/receivables";
import { parseRange, shiftDay } from "@/lib/reports";
import { whatsappLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer statement" };
const card = "bg-white border border-border-color rounded-md p-4";
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const num = "py-2 px-2 text-xs text-title text-right";

export default async function StatementPage({ searchParams }: { searchParams: Promise<{ customerId?: string; from?: string; to?: string }> }) {
  const user = await requireAccess("/receivables");
  const sp = await searchParams;
  const range = parseRange(sp, shiftDay(todayInputValue(), -89));
  const customers = await db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const data = sp.customerId ? await statementData(sp.customerId, range) : null;
  const open = data ? await openInvoices(data.customer.id) : [];
  const history = data ? await db.paymentReminder.findMany({ where: { customerId: data.customer.id }, orderBy: { createdAt: "desc" }, take: 8, include: { user: { select: { name: true } } } }) : [];
  const aging = Object.fromEntries(buckets.map((b) => [b, 0])) as Record<Bucket, number>;
  for (const i of open) aging[bucketOf(i.daysOverdue)] += i.balance;
  const owedNow = open.reduce((n, i) => n + i.balance, 0);
  const c = data?.customer;
  const wa = c ? whatsappLink(c.phone, statementMessage("en", { customerName: c.contactPerson || c.name, sender: user.name, balance: owedNow, asOf: formatDate(new Date()) })) : null;

  return (
    <>
      <PageHeader
        title="Customer statement"
        subtitle="Everything a customer was billed and paid in a period, with the balance after each line"
        actions={<>
          {data ? <PrintButton className={btn} /> : null}
          {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className={btn}><i className="ph-duotone ph-whatsapp-logo" /> Send balance on WhatsApp</a> : null}
          <Link href="/receivables" className={btn}>Overdue Follow-up</Link>
        </>}
      />
      <div className={card + " mb-4"}>
        <form className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-default">Customer<select name="customerId" defaultValue={sp.customerId ?? ""} className={inputClass} style={{ minWidth: "14rem" }} aria-label="Customer"><option value="">Choose a customer…</option>{customers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <label className="text-xs text-default">From<input type="date" name="from" defaultValue={range.from} className={inputClass} aria-label="From" /></label>
          <label className="text-xs text-default">To<input type="date" name="to" defaultValue={range.to} className={inputClass} aria-label="To" /></label>
          <button type="submit" className={btn}>Show statement</button>
        </form>
      </div>
      {!data ? <div className={card}><EmptyState icon="file-text">{sp.customerId ? "We couldn't find that customer." : "Choose a customer to see their statement."}</EmptyState></div> : (
        <>
          <div id="printableCard" className={card} style={{ maxWidth: "58rem" }} data-testid="statement">
            <div className="flex flex-wrap justify-between gap-4 pb-4 mb-4 border-b border-border-color">
              <div>
                <img src="/assets/img/logo.svg" alt="Kontena Desk" className="h-10 mb-2" />
                <p className="text-xs text-default mb-0">Container haulage · Dar es Salaam</p>
              </div>
              <div className="text-xs text-right">
                <p className="text-lg font-bold text-title mb-1">Statement of account</p>
                <p className="mb-0 text-default">Period: {formatDate(range.start)} to {formatDate(new Date(range.end.getTime() - 1))}</p>
                <p className="mb-0 text-default">Printed {formatDate(new Date())}</p>
              </div>
            </div>
            <div className="text-xs mb-4">
              <p className="font-bold text-title text-sm mb-0">{c!.name}</p>
              {c!.contactPerson ? <p className="mb-0 text-default">Attention: {c!.contactPerson}</p> : null}
              {c!.address ? <p className="mb-0 text-default">{c!.address}</p> : null}
              {c!.tin ? <p className="mb-0 text-default">TIN: {c!.tin}</p> : null}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="statement-table">
                <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Date</th><th className={th}>Document</th><th className={th}>Details</th><th className={th + " text-right"}>Billed</th><th className={th + " text-right"}>Paid / credited</th><th className={th + " text-right"}>Balance</th></tr></thead>
                <tbody>
                  <tr className="border-b border-border-color bg-gray-50"><td className="py-2 px-2 text-xs" colSpan={5}><b>Balance brought forward</b></td><td className={num} data-testid="opening">{formatTZS(data.opening)}</td></tr>
                  {data.rows.length === 0 ? <tr><td colSpan={6} className="py-4 px-2 text-xs text-default text-center">No billing or payments in this period.</td></tr> : null}
                  {data.rows.map((r, k) => (
                    <tr key={k} className="border-b border-border-color" data-kind={r.kind}>
                      <td className="py-2 px-2 text-xs text-default">{formatDate(r.date)}</td>
                      <td className="py-2 px-2 text-xs text-title">{r.kind === "invoice" ? "Invoice " : r.kind === "payment" ? "Payment, " : ""}{r.ref}</td>
                      <td className="py-2 px-2 text-xs text-default">{r.detail}</td>
                      <td className={num}>{r.debit ? formatTZS(r.debit) : ""}</td>
                      <td className={num}>{r.credit ? formatTZS(r.credit) : ""}</td>
                      <td className={num}>{formatTZS(r.balance)}</td>
                    </tr>
                  ))}
                  <tr className="bg-gray-50"><td className="py-2 px-2 text-xs" colSpan={3}><b>Totals and closing balance</b></td><td className={num} data-testid="total-billed">{formatTZS(data.totalDebit)}</td><td className={num} data-testid="total-paid">{formatTZS(data.totalCredit)}</td><td className={num + " font-bold"} data-testid="closing">{formatTZS(data.closing)}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="mt-4 text-xs">
              <p className="font-bold text-title mb-1">What is owed today, by age</p>
              <div className="flex flex-wrap gap-x-6 gap-y-1" data-testid="aging">
                {buckets.map((b) => <span key={b} data-bucket={b}><span className="text-default">{bucketLabels[b]}:</span> <b className="text-title">{formatTZS(aging[b])}</b></span>)}
              </div>
              <p className="mt-1 mb-0 text-default">Total owed today: <b className="text-title" data-testid="owed-now">{formatTZS(owedNow)}</b>. Payments that were reversed, and draft or void invoices, are not shown.</p>
            </div>
          </div>
          <div className={card + " mt-4"} style={{ maxWidth: "58rem" }}>
            <p className="font-bold text-title text-sm mb-2">Follow-up history</p>
            {history.length === 0 ? <p className="text-xs text-default mb-0">No follow-ups logged for this customer.</p> : (
              <ul className="list-none p-0 m-0 text-xs space-y-1" data-testid="history">
                {history.map((h) => <li key={h.id}>{formatDate(h.createdAt)} · {enumLabel(h.channel)} · {h.user?.name ?? "Someone"} · {formatTZS(h.amountOverdue)} overdue{h.promisedDate ? ` · promised ${formatDate(h.promisedDate)}` : ""}{h.note ? ` · ${h.note}` : ""}</li>)}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  );
}
