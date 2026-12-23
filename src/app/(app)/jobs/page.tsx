import { EmptyState } from "@/components/ui/EmptyState";
import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, jobStatusTone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { containerSizeLabel, enumLabel, formatDate, formatTZS } from "@/lib/format";
import { parseLocalDate } from "@/lib/jobs";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs" };

const statuses = ["PENDING", "ASSIGNED", "IN_TRANSIT", "DELIVERED", "CANCELLED"] as const;
const PAGE_SIZE = 25;
const smallBtn =
  "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left py-2 px-2 font-semibold text-gray-900";

type Params = { q?: string; status?: string; customerId?: string; from?: string; to?: string; page?: string; ok?: string; error?: string };

export default async function JobsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireAccess("/jobs");
  const sp = await searchParams;
  const { q = "", status = "", customerId = "", from = "", to = "", ok, error } = sp;
  const page = Math.max(1, Number(sp.page) || 1);
  const canEdit = can(user.role, "jobs:edit");

  const fromDate = parseLocalDate(from);
  const toDate = parseLocalDate(to);
  const where: Prisma.JobWhereInput = {
    ...(q
      ? {
          OR: [
            { jobNumber: { contains: q, mode: "insensitive" } },
            { containerNumber: { contains: q, mode: "insensitive" } },
            { reference: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...((statuses as readonly string[]).includes(status) ? { status: status as (typeof statuses)[number] } : {}),
    ...(customerId ? { customerId } : {}),
    ...(fromDate || toDate
      ? { scheduledAt: { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lt: new Date(toDate.getTime() + 86_400_000) } : {}) } }
      : {}),
  };

  const [jobs, total, customers, counts] = await Promise.all([
    db.job.findMany({
      where,
      include: { customer: true, pickup: true, dropoff: true, truck: true, driver: true },
      orderBy: [{ scheduledAt: "desc" }, { jobNumber: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.job.count({ where }),
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.job.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, customerId, from, to })) if (v) u.set(k, v);
    u.set("page", String(p));
    return `/jobs?${u}`;
  };

  return (
    <>
      <PageHeader
        title="Jobs"
        subtitle="Every container move, from booking to delivery"
        actions={
          canEdit ? (
            <Link href="/jobs/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1">
              <i className="icon-plus" /> New job
            </Link>
          ) : null
        }
      />
      <FlashMessage ok={ok} error={error} />

      <div className="flex flex-wrap gap-2 mb-3">
        {statuses.map((s) => (
          <Link key={s} href={`/jobs?status=${s}`} className="text-xs bg-white border border-border-color rounded-md px-3 py-1.5 text-default">
            {enumLabel(s)} <strong className="text-title">{count(s)}</strong>
          </Link>
        ))}
      </div>

      <div className="bg-white border border-border-color rounded-md p-4">
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <input name="q" defaultValue={q} placeholder="Job, container or reference" aria-label="Search" className={inputClass} style={{ maxWidth: "15rem" }} />
          <select name="status" defaultValue={status} aria-label="Status" className={inputClass} style={{ maxWidth: "10rem" }}>
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>{enumLabel(s)}</option>
            ))}
          </select>
          <select name="customerId" defaultValue={customerId} aria-label="Customer" className={inputClass} style={{ maxWidth: "13rem" }}>
            <option value="">All customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <input name="from" type="date" defaultValue={from} aria-label="From date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <input name="to" type="date" defaultValue={to} aria-label="To date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <button type="submit" className={smallBtn}>Filter</button>
          {q || status || customerId || from || to ? <Link href="/jobs" className="text-xs text-default">Clear</Link> : null}
        </form>

        {jobs.length === 0 ? (
          <EmptyState icon="package">{total === 0 && !(q || status || customerId || from || to) ? "No jobs yet." : "No jobs match that filter."}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className={th}>Job</th>
                  <th className={th}>Customer</th>
                  <th className={th}>Route</th>
                  <th className={th}>Container</th>
                  <th className={th}>Truck / driver</th>
                  <th className={th}>Price</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-b border-border-color last:border-0 align-top">
                    <td className="py-2.5 px-2 text-xs">
                      <Link href={`/jobs/${j.id}`} className="font-semibold text-primary">{j.jobNumber}</Link>
                      <br />
                      <span className="text-default">{formatDate(j.scheduledAt)}</span>
                    </td>
                    <td className="py-2.5 px-2 text-xs text-title">{j.customer.name}</td>
                    <td className="py-2.5 px-2 text-xs text-default">{j.pickup.name} → {j.dropoff.name}</td>
                    <td className="py-2.5 px-2 text-xs text-default">
                      {containerSizeLabel(j.containerSize)}
                      {j.containerNumber ? <><br />{j.containerNumber}</> : null}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-default">
                      {j.truck?.plateNumber ?? "Unassigned"}
                      {j.driver ? <><br />{j.driver.fullName}</> : null}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-title">{formatTZS(j.price + j.extraCharges)}</td>
                    <td className="py-2.5 px-2"><StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 ? (
          <div className="flex items-center justify-between mt-3 text-xs text-default">
            <span>{total} jobs · page {page} of {pages}</span>
            <span className="flex gap-2">
              {page > 1 ? <Link href={link(page - 1)} className={smallBtn}>Previous</Link> : null}
              {page < pages ? <Link href={link(page + 1)} className={smallBtn}>Next</Link> : null}
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}
