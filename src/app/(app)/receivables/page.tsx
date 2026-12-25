import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { Metric } from "@/components/ui/Metric";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { daysUntil, enumLabel, formatDate, formatTZS, startOfDay } from "@/lib/format";
import { reminderMessage } from "@/lib/followup";
import { openInvoices } from "@/lib/receivables";
import { todayInputValue } from "@/lib/jobs";
import { whatsappLink } from "@/lib/whatsapp";
import { logReminder } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overdue Follow-up" };
const card = "bg-white border border-border-color rounded-md p-4";
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer";
const th = "text-left py-2 px-2 font-semibold text-gray-900";

export default async function FollowUpPage({ searchParams }: { searchParams: Promise<{ min?: string; sort?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/receivables");
  const sp = await searchParams;
  const min = ["30", "60", "90"].includes(sp.min ?? "") ? Number(sp.min) : 1;
  const sort = sp.sort === "oldest" ? "oldest" : "amount";
  const canLog = can(user.role, "invoices:edit");

  const all = (await openInvoices()).filter((i) => i.daysOverdue > 0);
  const ids = [...new Set(all.map((i) => i.customerId))];
  const [customers, reminders] = await Promise.all([
    db.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, contactPerson: true, phone: true } }),
    db.paymentReminder.findMany({ where: { customerId: { in: ids } }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } } }),
  ]);
  const today = startOfDay();
  const rows = ids.map((id) => {
    const invs = all.filter((i) => i.customerId === id);
    const c = customers.find((x) => x.id === id)!;
    const mine = reminders.filter((r) => r.customerId === id);
    const last = mine[0] ?? null;
    const promise = mine.find((r) => r.promisedDate) ?? null;
    const brokenPromise = promise?.promisedDate ? promise.promisedDate < today : false;
    const message = (lang: "en" | "sw") => reminderMessage(lang, { customerName: c.contactPerson || c.name, sender: user.name, invoices: invs });
    return {
      c, invs, total: invs.reduce((n, i) => n + i.balance, 0), oldest: Math.max(...invs.map((i) => i.daysOverdue)), last, promise, brokenPromise,
      daysSinceFollowUp: last ? Math.max(0, -daysUntil(last.createdAt)) : null,
      wa: { en: whatsappLink(c.phone, message("en")), sw: whatsappLink(c.phone, message("sw")) },
    };
  });
  const shown = rows.filter((r) => r.oldest >= min).sort((a, b) => (sort === "oldest" ? b.oldest - a.oldest : b.total - a.total));
  const todayStr = todayInputValue();

  return (
    <>
      <PageHeader title="Overdue Follow-up" subtitle="Customers who are late paying: remind them, note what they promised, and see who needs a call" actions={<Link href="/receivables/statement" className={btn}><i className="ph-duotone ph-file-text" /> Customer statement</Link>} />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <Metric label="Total overdue" value={formatTZS(rows.reduce((n, r) => n + r.total, 0))} icon="warning-circle" tone="danger" alert={rows.length > 0} />
        <Metric label="Customers overdue" value={rows.length} icon="users" tone="warning" />
        <Metric label="Broken promises" value={rows.filter((r) => r.brokenPromise).length} icon="calendar-x" tone="orange" alert={rows.some((r) => r.brokenPromise)} />
        <Metric label="Not followed up for 7+ days" value={rows.filter((r) => r.daysSinceFollowUp === null || r.daysSinceFollowUp >= 7).length} icon="bell-ringing" tone="info" />
      </div>
      <div className={card}>
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <select name="min" defaultValue={String(min)} aria-label="How late" className={inputClass} style={{ maxWidth: "12rem" }}>
            <option value="1">Any lateness</option><option value="30">30+ days late</option><option value="60">60+ days late</option><option value="90">90+ days late</option>
          </select>
          <select name="sort" defaultValue={sort} aria-label="Sort by" className={inputClass} style={{ maxWidth: "12rem" }}>
            <option value="amount">Biggest amount first</option><option value="oldest">Oldest first</option>
          </select>
          <button type="submit" className={btn}>Show</button>
        </form>
        {shown.length === 0 ? <EmptyState icon="check-circle">{rows.length ? "No customers match that filter." : "Nobody is overdue. Well done."}</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="followup-table">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Customer</th><th className={th}>Overdue</th><th className={th}>Latest follow-up</th><th className={th}>Promise</th><th className={th}>Actions</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.c.id} className="border-b border-border-color last:border-0 align-top" data-customer={r.c.name}>
                    <td className="py-2.5 px-2 text-xs">
                      <Link href={`/receivables/statement?customerId=${r.c.id}`} className="font-semibold text-primary">{r.c.name}</Link>
                      <div className="text-default">{r.c.contactPerson ?? "No contact person"}{r.c.phone ? ` · ${r.c.phone}` : ""}</div>
                    </td>
                    <td className="py-2.5 px-2 text-xs">
                      <div className="font-semibold text-title" data-testid="overdue-total">{formatTZS(r.total)}</div>
                      <div className="text-default">{r.invs.length} invoice{r.invs.length === 1 ? "" : "s"}, oldest {r.oldest} day{r.oldest === 1 ? "" : "s"} late</div>
                    </td>
                    <td className="py-2.5 px-2 text-xs">
                      {r.last ? (<><div className="text-title">{enumLabel(r.last.channel)} · {formatDate(r.last.createdAt)}</div><div className="text-default">{r.last.user?.name ?? "Someone"}{r.last.note ? `: ${r.last.note}` : ""}</div></>) : <span className="text-default">Never</span>}
                    </td>
                    <td className="py-2.5 px-2 text-xs">
                      {r.promise?.promisedDate ? <StatusBadge tone={r.brokenPromise ? "danger" : "info"}>{r.brokenPromise ? "Broken: " : "Promised "}{formatDate(r.promise.promisedDate)}</StatusBadge> : <span className="text-default">None</span>}
                    </td>
                    <td className="py-2.5 px-2 text-xs">
                      <div className="flex flex-wrap gap-1.5 mb-1.5">
                        {r.wa.en ? <a href={r.wa.en} target="_blank" rel="noopener noreferrer" className={btn}><i className="ph-duotone ph-whatsapp-logo" /> WhatsApp (English)</a> : null}
                        {r.wa.sw ? <a href={r.wa.sw} target="_blank" rel="noopener noreferrer" className={btn}><i className="ph-duotone ph-whatsapp-logo" /> WhatsApp (Kiswahili)</a> : null}
                        {!r.wa.en ? <span className="text-default">No valid phone number. <Link href={`/customers/${r.c.id}/edit`} className="text-primary">Add one</Link></span> : null}
                      </div>
                      {canLog ? (
                        <details>
                          <summary className="cursor-pointer text-primary">Log a follow-up</summary>
                          <form action={logReminder} className="grid gap-2 mt-2" style={{ maxWidth: "16rem" }}>
                            <input type="hidden" name="customerId" value={r.c.id} />
                            <select name="channel" aria-label="How" defaultValue="WHATSAPP" className={inputClass}><option value="WHATSAPP">WhatsApp</option><option value="CALL">Phone call</option><option value="VISIT">Visit</option><option value="OTHER">Other</option></select>
                            <input name="promisedDate" type="date" min={todayStr} aria-label="Promised payment date" className={inputClass} />
                            <input name="note" maxLength={300} placeholder="Note, e.g. will pay Friday" aria-label="Note" className={inputClass} />
                            <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Save follow-up</button>
                          </form>
                        </details>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="text-xs text-default mt-3">WhatsApp opens your own WhatsApp with the message ready; nothing is sent until you press send. Afterwards, press <b>Log a follow-up</b> so the team knows who has been reminded.</p>
    </>
  );
}
