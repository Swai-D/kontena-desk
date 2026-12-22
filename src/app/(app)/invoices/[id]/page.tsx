import { PrintButton } from "@/components/ui/PrintButton";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { containerSizeLabel, enumLabel, formatDate, formatTZS } from "@/lib/format";
import { todayInputValue } from "@/lib/jobs";
import { effectiveStatus } from "@/lib/invoice-status";
import { markSent, recordPayment, voidInvoice } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice" };
const tone: Record<string, Tone> = { DRAFT: "gray", SENT: "info", PARTIAL: "warning", PAID: "success", VOID: "gray", OVERDUE: "danger" };
const card = "bg-white border border-border-color rounded-md p-4";
const lbl = "text-xs text-default mb-1 block";
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left py-2 px-2 font-semibold text-gray-900";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/invoices");
  const { id } = await params;
  const sp = await searchParams;
  const inv = await db.invoice.findUnique({
    where: { id },
    include: { customer: true, payments: { orderBy: { paidAt: "asc" } }, jobs: { include: { pickup: true, dropoff: true }, orderBy: { deliveredAt: "asc" } } },
  });
  if (!inv) notFound();
  const canEdit = can(user.role, "invoices:edit");
  const paid = inv.payments.reduce((n, p) => n + p.amount, 0);
  const balance = inv.status === "VOID" ? 0 : inv.total - paid;
  const eff = effectiveStatus(inv.status, inv.dueDate);
  const open = inv.status === "SENT" || inv.status === "PARTIAL";
  const today = todayInputValue();

  return (
    <>
      <PageHeader
        title={inv.number}
        subtitle={`${inv.customer.name} · issued ${formatDate(inv.issueDate)} · due ${formatDate(inv.dueDate)}`}
        actions={<><StatusBadge tone={tone[eff]}>{enumLabel(eff)}</StatusBadge><PrintButton className={btn} /><Link href="/invoices" className={btn}>Back to invoices</Link></>}
      />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="flex flex-col gap-4">
        {canEdit && (inv.status === "DRAFT" || inv.status !== "VOID" && inv.payments.length === 0) ? (
          <div className={card}>
            <div className="flex flex-wrap gap-2">
              {inv.status === "DRAFT" ? <form action={markSent}><input type="hidden" name="id" value={inv.id} /><button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Mark as sent</button></form> : null}
              {inv.payments.length === 0 ? <form action={voidInvoice}><input type="hidden" name="id" value={inv.id} /><ConfirmButton title="Void this invoice?" message="A voided invoice can no longer be paid." className={btn}>Void invoice</ConfirmButton></form> : null}
            </div>
            {inv.status === "DRAFT" ? <p className="text-xs text-default mt-2 mb-0">Payments can be recorded once the invoice is marked as sent.</p> : null}
          </div>
        ) : null}

        <div id="printableCard" className={card}>
          <div className="flex flex-wrap justify-between gap-4 pb-4 mb-4 border-b border-border-color">
            <div>
              <img src="/assets/img/logo.svg" alt="Kontena Desk" className="h-10 mb-2" />
              <p className="text-xs text-default mb-0">Container haulage · Dar es Salaam</p>
            </div>
            <div className="text-end">
              <h2 className="text-xl font-bold text-title mb-1">Invoice {inv.number}</h2>
              <p className="text-xs text-default mb-0">Issued {formatDate(inv.issueDate)}</p>
              <p className="text-xs text-default mb-0">Due {formatDate(inv.dueDate)}</p>
            </div>
          </div>
          <p className="text-xs text-default mb-1">Billed to</p>
          <p className="text-sm font-bold text-title mb-4">{inv.customer.name}</p>

          {inv.jobs.length === 0 ? <p className="text-xs text-default mb-0">No jobs on this invoice{inv.status === "VOID" ? " (voided, so the jobs were released)" : ""}.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Job</th><th className={th}>Delivered</th><th className={th}>Route</th><th className={th}>Amount</th></tr></thead>
              <tbody>{inv.jobs.map((j) => (
                <tr key={j.id} className="border-b border-border-color last:border-0">
                  <td className="py-2 px-2 text-xs"><Link href={`/jobs/${j.id}`} className="font-semibold text-primary">{j.jobNumber}</Link>{j.containerNumber ? <><br /><span className="text-default">{j.containerNumber}</span></> : null}</td>
                  <td className="py-2 px-2 text-xs text-default">{formatDate(j.deliveredAt)}</td>
                  <td className="py-2 px-2 text-xs text-default">{j.pickup.name} → {j.dropoff.name} · {containerSizeLabel(j.containerSize)}</td>
                  <td className="py-2 px-2 text-xs text-title">{formatTZS(j.price + j.extraCharges)}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          <dl className="ms-auto mt-4 mb-0 space-y-1 text-sm" style={{ maxWidth: "18rem" }}>
            <div className="flex justify-between gap-3"><dt className="text-default">Total</dt><dd className="font-bold text-title mb-0">{formatTZS(inv.total)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-default">Paid</dt><dd className="text-title mb-0">{formatTZS(paid)}</dd></div>
            <div className="flex justify-between gap-3 pt-2 border-t border-border-color"><dt className="font-bold text-title">Balance due</dt><dd className="text-lg font-bold text-title mb-0">{formatTZS(balance)}</dd></div>
          </dl>
          {inv.notes ? <p className="text-xs text-default mt-3 mb-0">Notes: {inv.notes}</p> : null}
        </div>

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Payments</h2>
          {inv.payments.length === 0 ? <p className="text-xs text-default mb-0">No payments yet.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <tbody>{inv.payments.map((p) => (
                <tr key={p.id} className="border-b border-border-color last:border-0">
                  <td className="py-2 px-2 text-xs text-default">{formatDate(p.paidAt)}</td>
                  <td className="py-2 px-2 text-xs text-title">{formatTZS(p.amount)}</td>
                  <td className="py-2 px-2 text-xs text-default">{enumLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          {canEdit && open ? (
            <form action={recordPayment} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end mt-4 pt-4 border-t border-border-color">
              <input type="hidden" name="id" value={inv.id} />
              <div><label htmlFor="amount" className={lbl}>Amount (balance {formatTZS(balance)})</label><input id="amount" name="amount" inputMode="numeric" required defaultValue={balance} className={inputClass} /></div>
              <div><label htmlFor="paidAt" className={lbl}>Date received</label><input id="paidAt" name="paidAt" type="date" max={today} defaultValue={today} required className={inputClass} /></div>
              <div><label htmlFor="method" className={lbl}>Method</label><select id="method" name="method" defaultValue="BANK_TRANSFER" className={inputClass}><option value="BANK_TRANSFER">Bank transfer</option><option value="MOBILE_MONEY">Mobile money</option><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option></select></div>
              <div><label htmlFor="reference" className={lbl}>Reference (optional)</label><input id="reference" name="reference" className={inputClass} /></div>
              <div className="md:col-span-4"><button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Record payment</button></div>
            </form>
          ) : null}
        </div>
      </div>
    </>
  );
}
