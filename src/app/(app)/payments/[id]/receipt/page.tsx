import { PrintButton } from "@/components/ui/PrintButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment receipt" };
const card = "bg-white border border-border-color rounded-md p-4";
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left py-2 px-2 font-semibold text-gray-900";

export default async function PaymentReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess("/payments");
  const { id } = await params;
  const payment = await db.payment.findUnique({
    where: { id },
    include: {
      invoice: {
        include: {
          customer: true,
          payments: { where: { reversedAt: null }, select: { amount: true } },
          creditNotes: { where: { voidedAt: null }, select: { amount: true } },
        },
      },
    },
  });
  if (!payment) notFound();
  const inv = payment.invoice;
  const paid = inv.payments.reduce((n, p) => n + p.amount, 0);
  const credited = inv.creditNotes.reduce((n, c) => n + c.amount, 0);
  const balance = inv.status === "VOID" ? 0 : inv.total - paid - credited;
  const reversed = Boolean(payment.reversedAt);
  const receiptNo = `RCT-${payment.id.slice(-8).toUpperCase()}`;

  return (
    <>
      <PageHeader
        title="Payment receipt"
        subtitle={`${inv.customer.name} · ${formatTZS(payment.amount)} · ${formatDate(payment.paidAt)}`}
        actions={<><PrintButton className={btn} /><Link href={`/invoices/${inv.id}`} className={btn}>Back to invoice</Link><Link href="/payments" className={btn}>Payments</Link></>}
      />
      <div id="printableCard" className={card} style={{ maxWidth: "46rem" }}>
        <div className="flex flex-wrap justify-between gap-4 pb-4 mb-4 border-b border-border-color">
          <div>
            <img src="/assets/img/logo.svg" alt="Kontena Desk" className="h-10 mb-2" />
            <p className="text-xs text-default mb-0">Container haulage · Dar es Salaam</p>
          </div>
          <div className="text-end">
            <h2 className="text-xl font-bold text-title mb-1">Payment receipt</h2>
            <p className="text-xs text-default mb-0">Receipt {receiptNo}</p>
            <p className="text-xs text-default mb-0">Date {formatDate(payment.paidAt)}</p>
          </div>
        </div>

        {reversed ? (
          <div className="border border-danger rounded-md p-3 mb-4" role="note">
            <div className="flex items-center gap-2 mb-1">
              <i className="ph-duotone ph-warning-circle text-danger" />
              <StatusBadge tone="danger">Reversed</StatusBadge>
            </div>
            <p className="text-xs text-title mb-0">
              This payment was reversed on {formatDate(payment.reversedAt)}. Reason: {payment.reversalReason || "Not stated"}.
              It is kept for records only and is not counted in the invoice balance.
            </p>
          </div>
        ) : null}

        <p className="text-xs text-default mb-1">Received from</p>
        <p className="text-sm font-bold text-title mb-4">{inv.customer.name}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-xs text-default mb-1">Applied to invoice</p>
            <p className="text-sm font-semibold text-title mb-0">{inv.number}</p>
            <p className="text-xs text-default mb-0">Issued {formatDate(inv.issueDate)} · due {formatDate(inv.dueDate)}</p>
          </div>
          <div className="sm:text-end">
            <p className="text-xs text-default mb-1">Amount received</p>
            <p className="text-2xl font-bold text-title mb-0">{formatTZS(payment.amount)}</p>
          </div>
        </div>

        <div className="overflow-x-auto"><table className="w-full text-sm">
          <tbody>
            <tr className="border-b border-border-color"><th className={th}>Payment date</th><td className="py-2 px-2 text-xs text-title">{formatDate(payment.paidAt)}</td></tr>
            <tr className="border-b border-border-color"><th className={th}>Method</th><td className="py-2 px-2 text-xs text-title">{enumLabel(payment.method)}</td></tr>
            <tr className="border-b border-border-color"><th className={th}>Reference</th><td className="py-2 px-2 text-xs text-title">{payment.reference || "—"}</td></tr>
            <tr className="border-b border-border-color"><th className={th}>Status</th><td className="py-2 px-2 text-xs">{reversed ? <StatusBadge tone="danger">Reversed</StatusBadge> : <StatusBadge tone="success">Active</StatusBadge>}</td></tr>
            {payment.notes ? <tr className="border-b border-border-color"><th className={th}>Notes</th><td className="py-2 px-2 text-xs text-default">{payment.notes}</td></tr> : null}
          </tbody>
        </table></div>

        <dl className="ms-auto mt-4 mb-0 space-y-1 text-sm" style={{ maxWidth: "18rem" }}>
          <div className="flex justify-between gap-3"><dt className="text-default">Invoice total</dt><dd className="font-bold text-title mb-0">{formatTZS(inv.total)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-default">Paid to date</dt><dd className="text-title mb-0">{formatTZS(paid)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-default">Credits</dt><dd className="text-title mb-0">{formatTZS(credited)}</dd></div>
          <div className="flex justify-between gap-3 pt-2 border-t border-border-color"><dt className="font-bold text-title">Current invoice balance</dt><dd className="font-bold text-title mb-0">{formatTZS(balance)}</dd></div>
        </dl>

        <p className="text-xs text-default mt-4 mb-0">Thank you. Please keep this receipt for your records.</p>
      </div>
    </>
  );
}
