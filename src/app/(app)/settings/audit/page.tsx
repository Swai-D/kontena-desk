import Link from "next/link";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { auditGroups } from "@/lib/audit";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDate, formatTime } from "@/lib/format";
import { parseLocalDate } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity Log" };
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const PAGE_SIZE = 50;

type SP = { group?: string; user?: string; from?: string; to?: string; page?: string };

export default async function AuditPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAccess("/settings/audit");
  const sp = await searchParams;
  const group = sp.group && sp.group in auditGroups ? sp.group : "";
  const from = sp.from ? parseLocalDate(sp.from) : null;
  const to = sp.to ? parseLocalDate(sp.to) : null;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const where = {
    ...(group ? { action: { startsWith: `${group}.` } } : {}),
    ...(sp.user ? { userId: sp.user } : {}),
    ...(from || to
      ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: new Date(to.getTime() + 86_400_000) } : {}) } }
      : {}),
  };

  const [rows, total, users] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.auditLog.count({ where }),
    db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => {
    const q = new URLSearchParams();
    if (group) q.set("group", group);
    if (sp.user) q.set("user", sp.user);
    if (sp.from) q.set("from", sp.from);
    if (sp.to) q.set("to", sp.to);
    q.set("page", String(p));
    return `/settings/audit?${q}`;
  };

  return (
    <>
      <PageHeader title="Activity Log" subtitle="Who changed what, newest first. Only owners can see this page." />
      <div className="bg-white border border-border-color rounded-md p-4">
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <select name="group" defaultValue={group} aria-label="Type of activity" className={inputClass} style={{ maxWidth: "13rem" }}>
            <option value="">All activity</option>
            {Object.entries(auditGroups).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select name="user" defaultValue={sp.user ?? ""} aria-label="Person" className={inputClass} style={{ maxWidth: "12rem" }}>
            <option value="">Everyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <input name="from" type="date" defaultValue={sp.from ?? ""} aria-label="From date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <input name="to" type="date" defaultValue={sp.to ?? ""} aria-label="To date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Filter</button>
          <Link href="/settings/audit" className="text-xs text-default">Clear</Link>
        </form>

        {rows.length === 0 ? (
          <p className="text-xs text-default mb-0" data-testid="audit-empty">Nothing recorded for these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="audit-table">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className={th}>When</th>
                  <th className={th}>Who</th>
                  <th className={th}>What happened</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border-color last:border-0">
                    <td className="py-2.5 px-2 text-xs text-default whitespace-nowrap">{formatDate(r.createdAt)} {formatTime(r.createdAt)}</td>
                    <td className="py-2.5 px-2 text-xs text-title whitespace-nowrap">{r.userName}</td>
                    <td className="py-2.5 px-2 text-xs text-title">
                      {r.summary}
                      <span className="text-default"> · {auditGroups[r.action.split(".")[0]] ?? r.entity}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between mt-3 text-xs text-default">
          <span>{total} entries · page {page} of {pages}</span>
          <span className="flex gap-3">
            {page > 1 ? <Link href={link(page - 1)} className="text-primary">Newer</Link> : null}
            {page < pages ? <Link href={link(page + 1)} className="text-primary">Older</Link> : null}
          </span>
        </div>
      </div>
    </>
  );
}
