import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { Metric } from "@/components/ui/Metric";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatTZS } from "@/lib/format";
import { currentMonth } from "@/lib/payroll";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trailers" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", MAINTENANCE: "danger", RETURNED: "gray" };
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left text-xs font-semibold text-default px-3 py-2 border-b border-border-color whitespace-nowrap";
const td = "px-3 py-2 text-sm border-b border-border-color";

export default async function TrailersPage({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/trailers");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const month = currentMonth();
  const where: Prisma.TrailerWhereInput = q
    ? { OR: [{ plateNumber: { contains: q, mode: "insensitive" } }, { owner: { name: { contains: q, mode: "insensitive" } } }, { trailerType: { contains: q, mode: "insensitive" } }] }
    : {};
  const [trailers, all] = await Promise.all([
    db.trailer.findMany({
      where,
      orderBy: [{ status: "asc" }, { plateNumber: "asc" }],
      include: {
        owner: { select: { name: true } },
        jobs: { where: { status: "IN_TRANSIT" }, select: { jobNumber: true, id: true }, take: 1 },
        rentPayments: { where: { month }, select: { id: true } },
      },
    }),
    db.trailer.findMany({ select: { status: true, monthlyRent: true, rentPayments: { where: { month }, select: { id: true } } } }),
  ]);
  const kept = all.filter((t) => t.status !== "RETURNED");
  const rentTotal = kept.reduce((sum, t) => sum + t.monthlyRent, 0);
  const unpaid = kept.filter((t) => t.rentPayments.length === 0);
  const unpaidTotal = unpaid.reduce((sum, t) => sum + t.monthlyRent, 0);
  const canEdit = can(user.role, "trailers:edit");

  return (
    <>
      <PageHeader
        title="Trailers"
        subtitle="Trailers we rent from their owners. Each job pairs one with a truck."
        actions={
          <>
            <Link href="/trailers/owners" className={btn}>Owners</Link>
            {canEdit ? <Link href="/trailers/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1"><i className="ph ph-plus" /> Add trailer</Link> : null}
          </>
        }
      />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Metric label="Trailers with us" value={kept.length} icon="truck-trailer" tone="primary" sub={`${all.length - kept.length} returned`} />
        <Metric label="Rent each month" value={formatTZS(rentTotal)} icon="money" tone="info" />
        <Metric label={`Rent not yet recorded (${month})`} value={unpaid.length} icon="hourglass" tone="warning" alert={unpaid.length > 0} sub={unpaid.length ? formatTZS(unpaidTotal) : "All recorded"} />
        <Metric label="On a trip now" value={trailers.filter((t) => t.jobs.length > 0).length} icon="path" tone="success" />
      </div>

      <form className="flex gap-2 mb-3" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Search plate, owner or type" aria-label="Search trailers" className={`${inputClass} max-w-sm`} />
        <button type="submit" className={btn}>Search</button>
        {q ? <Link href="/trailers" className={btn}>Clear</Link> : null}
      </form>

      {trailers.length === 0 ? (
        <EmptyState icon="truck-trailer">{q ? "No trailer matches that search." : "No trailers yet. Add the owner first, then the trailer."}</EmptyState>
      ) : (
        <div className="bg-white border border-border-color rounded-md overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Trailer</th><th className={th}>Owner</th><th className={th}>Type</th><th className={th}>Capacity</th>
                <th className={th}>Rent a month</th><th className={th}>Status</th><th className={th}>Rent {month}</th>
              </tr>
            </thead>
            <tbody>
              {trailers.map((t) => (
                <tr key={t.id}>
                  <td className={td}><Link href={`/trailers/${t.id}`} className="text-primary font-semibold">{t.plateNumber}</Link></td>
                  <td className={td}>{t.owner.name}</td>
                  <td className={td}>{t.trailerType ?? "—"}</td>
                  <td className={td}>{t.capacityTons ? `${t.capacityTons} t` : "—"}</td>
                  <td className={td}>{formatTZS(t.monthlyRent)}</td>
                  <td className={td}>
                    <StatusBadge tone={t.jobs.length ? "warning" : statusTone[t.status]}>{t.jobs.length ? `On ${t.jobs[0].jobNumber}` : enumLabel(t.status)}</StatusBadge>
                  </td>
                  <td className={td}>
                    {t.status === "RETURNED" ? "—" : t.rentPayments.length ? <StatusBadge tone="success">Recorded</StatusBadge> : <StatusBadge tone="warning">Not recorded</StatusBadge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
