import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { containerSizeLabel, formatDate, formatTZS } from "@/lib/format";
import { todayInputValue } from "@/lib/jobs";
import { createInvoice } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "New invoice" };
const card = "bg-white border border-border-color rounded-md p-4";
const lbl = "text-xs text-default mb-1 block";
const th = "text-left py-2 px-2 font-semibold text-gray-900";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ customerId?: string; error?: string }> }) {
  await requireCapability("invoices:edit");
  const { customerId = "", error } = await searchParams;
  const customers = await db.customer.findMany({ orderBy: { name: "asc" } });
  const customer = customers.find((c) => c.id === customerId);
  const jobs = customer
    ? await db.job.findMany({ where: { customerId: customer.id, status: "DELIVERED", invoiceId: null }, include: { pickup: true, dropoff: true }, orderBy: { deliveredAt: "asc" } })
    : [];
  const today = todayInputValue();
  const due = customer ? new Date(new Date(`${today}T00:00:00Z`).getTime() + customer.paymentTermsDays * 86_400_000).toISOString().slice(0, 10) : today;

  return (
    <>
      <PageHeader title="New invoice" subtitle="Pick a customer, then the delivered jobs to bill" />
      <FlashMessage error={error} />
      <div className={`${card} mb-4`}>
        <form className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="customerId" className={lbl}>Customer</label>
            <select id="customerId" name="customerId" defaultValue={customerId} className={inputClass} style={{ minWidth: "16rem" }}>
              <option value="">Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Show jobs to bill</button>
        </form>
      </div>
      {customer ? (
        <div className={card}>
          {jobs.length === 0 ? (
            <p className="text-xs text-default mb-0">{customer.name} has no delivered jobs waiting to be invoiced.</p>
          ) : (
            <form action={createInvoice}>
              <input type="hidden" name="customerId" value={customer.id} />
              <div className="overflow-x-auto mb-4">
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Bill</th><th className={th}>Job</th><th className={th}>Delivered</th><th className={th}>Route</th><th className={th}>Amount</th></tr></thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id} className="border-b border-border-color last:border-0">
                        <td className="py-2 px-2"><input type="checkbox" name="jobId" value={j.id} defaultChecked aria-label={`Bill ${j.jobNumber}`} /></td>
                        <td className="py-2 px-2 text-xs"><Link href={`/jobs/${j.id}`} className="font-semibold text-primary">{j.jobNumber}</Link>{j.containerNumber ? <><br /><span className="text-default">{j.containerNumber}</span></> : null}</td>
                        <td className="py-2 px-2 text-xs text-default">{formatDate(j.deliveredAt)}</td>
                        <td className="py-2 px-2 text-xs text-default">{j.pickup.name} → {j.dropoff.name} · {containerSizeLabel(j.containerSize)}</td>
                        <td className="py-2 px-2 text-xs text-title">{formatTZS(j.price + j.extraCharges)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                <div><label htmlFor="issueDate" className={lbl}>Issue date</label><input id="issueDate" name="issueDate" type="date" max={today} defaultValue={today} required className={inputClass} /></div>
                <div><label htmlFor="dueDate" className={lbl}>Due date ({customer.paymentTermsDays}-day terms)</label><input id="dueDate" name="dueDate" type="date" defaultValue={due} required className={inputClass} /></div>
                <div><label htmlFor="notes" className={lbl}>Notes (optional)</label><input id="notes" name="notes" className={inputClass} /></div>
              </div>
              <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Create invoice</button>
            </form>
          )}
        </div>
      ) : null}
    </>
  );
}
