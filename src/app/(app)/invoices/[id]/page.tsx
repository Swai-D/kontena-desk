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
import { activeCreditTotal, activePaymentTotal, invoiceBalance } from "@/lib/invoice-calc";
import { effectiveStatus } from "@/lib/invoice-status";
import { createCreditNote, markSent, recordPayment, reversePayment, updateInvoice, voidCreditNote, voidInvoice } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice" };
const tone: Record<string, Tone> = { DRAFT: "gray", SENT: "info", PARTIAL: "warning", PAID: "success", VOID: "gray", CREDITED: "primary", OVERDUE: "danger" };
const card = "bg-white border border-border-color rounded-md p-4";
const lbl = "text-xs text-default mb-1 block";
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const iso = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(d);

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/invoices");
  const { id } = await params;
  const sp = await searchParams;
  const inv = await db.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      payments: { orderBy: { paidAt: "asc" } },
      creditNotes: { orderBy: { issuedAt: "asc" } },
      jobs: { include: { pickup: true, dropoff: true }, orderBy: { deliveredAt: "asc" } },
    },
  });
  if (!inv) notFound();
  const canEdit = can(user.role, "invoices:edit");
  const activePayments = inv.payments.filter((p) => !p.reversedAt);
  const reversedPayments = inv.payments.filter((p) => p.reversedAt);
  const activeCredits = inv.creditNotes.filter((c) => !c.voidedAt);
  const voidedCredits = inv.creditNotes.filter((c) => c.voidedAt);
  const paid = activePaymentTotal(inv.payments);
  const credited = activeCreditTotal(inv.creditNotes);
  const balance = inv.status === "VOID" ? 0 : invoiceBalance(inv.total, paid, credited);
  const eff = effectiveStatus(inv.status, inv.dueDate);
  const open = (inv.status === "SENT" || inv.status === "PARTIAL") && balance > 0;
  const canVoid = inv.status !== "VOID" && activePayments.length === 0 && activeCredits.length === 0;
  const today = todayInputValue();

  return (
    <>
      <PageHeader
        title={inv.number}
        subtitle={`${inv.customer.name} · issued ${formatDate(inv.issueDate)} · due ${formatDate(inv.dueDate)}`}
        actions={<><StatusBadge tone={tone[eff]}>{enumLabel(eff)}</StatusBadge><PrintButton className={btn} /><Link href={`/receivables/statement?customerId=${inv.customerId}`} className={btn}>Customer statement</Link><Link href="/invoices" className={btn}>Back to invoices</Link></>}
      />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="flex flex-col gap-4">
        {canEdit && inv.status !== "VOID" ? (
          <div className={card}>
            {inv.status === "DRAFT" || canVoid ? (
              <div className="flex flex-wrap gap-2">
                {inv.status === "DRAFT" ? (
                  <form action={markSent}><input type="hidden" name="id" value={inv.id} /><button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Mark as sent</button></form>
                ) : null}
                {canVoid ? (
                  <form action={voidInvoice}><input type="hidden" name="id" value={inv.id} /><ConfirmButton title="Void this invoice?" message={activePayments.length || activeCredits.length ? "This invoice still has payments or credits." : "A voided invoice can no longer be paid."} className={btn}>Void invoice</ConfirmButton></form>
                ) : null}
              </div>
            ) : null}
            {inv.status === "DRAFT" ? <p className="text-xs text-default mt-2 mb-0">Payments can be recorded once the invoice is marked as sent.</p> : null}
            <details className={inv.status === "DRAFT" || canVoid ? "mt-3" : ""}>
              <summary className="text-xs text-primary cursor-pointer">Edit due date and notes</summary>
              <form action={updateInvoice} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end mt-3">
                <input type="hidden" name="id" value={inv.id} />
                <div><label htmlFor="dueDate" className={lbl}>Due date</label><input id="dueDate" name="dueDate" type="date" min={iso(inv.issueDate)} defaultValue={iso(inv.dueDate)} required className={inputClass} /></div>
                <div><label htmlFor="notes" className={lbl}>Notes</label><input id="notes" name="notes" maxLength={200} defaultValue={inv.notes ?? ""} className={inputClass} /></div>
                <div><button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Save changes</button></div>
              </form>
            </details>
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
            <div className="flex justify-between gap-3"><dt className="text-default">Credits</dt><dd className="text-title mb-0">{formatTZS(credited)}</dd></div>
            <div className="flex justify-between gap-3 pt-2 border-t border-border-color"><dt className="font-bold text-title">Balance due</dt><dd className="text-lg font-bold text-title mb-0">{formatTZS(balance)}</dd></div>
          </dl>
          {inv.notes ? <p className="text-xs text-default mt-3 mb-0">Notes: {inv.notes}</p> : null}
        </div>

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Payments</h2>
          {activePayments.length === 0 ? <p className="text-xs text-default mb-0">No payments yet.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Date</th><th className={th}>Amount</th><th className={th}>Method</th><th className={th}>Receipt</th>{canEdit ? <th className={th}>Correction</th> : null}</tr></thead>
              <tbody>{activePayments.map((p) => (
                <tr key={p.id} className="border-b border-border-color last:border-0">
                  <td className="py-2 px-2 text-xs text-default">{formatDate(p.paidAt)}</td>
                  <td className="py-2 px-2 text-xs text-title">{formatTZS(p.amount)}</td>
                  <td className="py-2 px-2 text-xs text-default">{enumLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}</td>
                  <td className="py-2 px-2 text-xs"><Link href={`/payments/${p.id}/receipt`} className="text-primary">Receipt</Link></td>
                  {canEdit ? (
                    <td className="py-2 px-2 text-xs align-top">
                      <details>
                        <summary className="text-danger cursor-pointer">Reverse</summary>
                        <form action={reversePayment} className="mt-1 flex flex-col gap-1" style={{ minWidth: "12rem" }}>
                          <input type="hidden" name="paymentId" value={p.id} />
                          <input name="reason" required minLength={3} maxLength={200} placeholder="Why is this payment reversed?" aria-label={`Reason for reversing ${formatTZS(p.amount)} payment`} className={inputClass} />
                          <button type="submit" className="btn-sm bg-danger text-white border border-danger cursor-pointer self-start">Confirm reversal</button>
                        </form>
                      </details>
                    </td>
                  ) : null}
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
          {reversedPayments.length > 0 ? (
            <div className="mt-4 pt-4 border-t border-border-color">
              <h3 className="text-sm font-bold text-title mb-2">Reversed payments</h3>
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Date</th><th className={th}>Amount</th><th className={th}>Method</th><th className={th}>Reversed on</th><th className={th}>Reason</th><th className={th}>Receipt</th></tr></thead>
                <tbody>{reversedPayments.map((p) => (
                  <tr key={p.id} className="border-b border-border-color last:border-0">
                    <td className="py-2 px-2 text-xs text-default">{formatDate(p.paidAt)}</td>
                    <td className="py-2 px-2 text-xs text-default line-through">{formatTZS(p.amount)}</td>
                    <td className="py-2 px-2 text-xs text-default">{enumLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}</td>
                    <td className="py-2 px-2 text-xs text-default">{formatDate(p.reversedAt)}</td>
                    <td className="py-2 px-2 text-xs text-default">{p.reversalReason ?? "—"}</td>
                    <td className="py-2 px-2 text-xs"><Link href={`/payments/${p.id}/receipt`} className="text-primary">Receipt</Link></td>
                  </tr>))}</tbody>
              </table></div>
            </div>
          ) : null}
        </div>

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Credit notes</h2>
          {activeCredits.length === 0 ? <p className="text-xs text-default mb-0">No active credit notes.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Number</th><th className={th}>Date</th><th className={th}>Reason</th><th className={th}>Amount</th>{canEdit ? <th className={th}>Correction</th> : null}</tr></thead>
              <tbody>{activeCredits.map((c) => (
                <tr key={c.id} className="border-b border-border-color last:border-0">
                  <td className="py-2 px-2 text-xs font-semibold text-title">{c.number}</td>
                  <td className="py-2 px-2 text-xs text-default">{formatDate(c.issuedAt)}</td>
                  <td className="py-2 px-2 text-xs text-default">{c.reason}</td>
                  <td className="py-2 px-2 text-xs text-title">{formatTZS(c.amount)}</td>
                  {canEdit ? (
                    <td className="py-2 px-2 text-xs align-top">
                      <details>
                        <summary className="text-danger cursor-pointer">Void</summary>
                        <form action={voidCreditNote} className="mt-1 flex flex-col gap-1" style={{ minWidth: "12rem" }}>
                          <input type="hidden" name="creditNoteId" value={c.id} />
                          <input name="reason" required minLength={3} maxLength={200} placeholder="Why is this credit note voided?" aria-label={`Reason for voiding credit note ${c.number}`} className={inputClass} />
                          <button type="submit" className="btn-sm bg-danger text-white border border-danger cursor-pointer self-start">Confirm void</button>
                        </form>
                      </details>
                    </td>
                  ) : null}
                </tr>))}</tbody>
            </table></div>
          )}
          {canEdit && open ? (
            <form action={createCreditNote} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end mt-4 pt-4 border-t border-border-color">
              <input type="hidden" name="id" value={inv.id} />
              <div><label htmlFor="creditAmount" className={lbl}>Amount (balance {formatTZS(balance)})</label><input id="creditAmount" name="amount" inputMode="numeric" required defaultValue={balance} className={inputClass} /></div>
              <div><label htmlFor="creditIssuedAt" className={lbl}>Date issued</label><input id="creditIssuedAt" name="issuedAt" type="date" min={iso(inv.issueDate)} max={today} defaultValue={today} required className={inputClass} /></div>
              <div><label htmlFor="creditReason" className={lbl}>Reason</label><input id="creditReason" name="reason" required minLength={3} maxLength={200} placeholder="e.g. Damaged cargo discount" className={inputClass} /></div>
              <div><button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Issue credit note</button></div>
            </form>
          ) : null}
          {voidedCredits.length > 0 ? (
            <div className="mt-4 pt-4 border-t border-border-color">
              <h3 className="text-sm font-bold text-title mb-2">Voided credit notes</h3>
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Number</th><th className={th}>Date</th><th className={th}>Reason</th><th className={th}>Amount</th><th className={th}>Voided on</th><th className={th}>Void reason</th></tr></thead>
                <tbody>{voidedCredits.map((c) => (
                  <tr key={c.id} className="border-b border-border-color last:border-0">
                    <td className="py-2 px-2 text-xs text-default line-through">{c.number}</td>
                    <td className="py-2 px-2 text-xs text-default">{formatDate(c.issuedAt)}</td>
                    <td className="py-2 px-2 text-xs text-default">{c.reason}</td>
                    <td className="py-2 px-2 text-xs text-default line-through">{formatTZS(c.amount)}</td>
                    <td className="py-2 px-2 text-xs text-default">{formatDate(c.voidedAt)}</td>
                    <td className="py-2 px-2 text-xs text-default">{c.voidReason ?? "—"}</td>
                  </tr>))}</tbody>
              </table></div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
