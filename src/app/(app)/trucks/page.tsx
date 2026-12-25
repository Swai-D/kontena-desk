import Link from "next/link";
import { TruckArt } from "@/components/fleet/truck/TruckArt";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dueState, DUE_SOON_DAYS, latestDocuments } from "@/lib/fleet";
import { daysUntil, enumLabel } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trucks" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", ON_JOB: "warning", MAINTENANCE: "danger", INACTIVE: "gray" };
const statuses = ["AVAILABLE", "ON_JOB", "MAINTENANCE", "INACTIVE"] as const;
const filterBtn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const chipBase = "text-xs border rounded-md px-3 py-1.5 inline-flex items-center gap-1.5";
const chipActive = "border-primary bg-primary text-white";
const chipIdle = "bg-white border-border-color text-default hover:bg-light";

export default async function TrucksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; ok?: string; error?: string }>;
}) {
  const user = await requireAccess("/trucks");
  const sp = await searchParams;
  const { ok, error } = sp;
  const q = (sp.q ?? "").trim();
  const statusParam = (sp.status ?? "").trim().toUpperCase();
  const status = (statuses as readonly string[]).includes(statusParam) ? (statusParam as (typeof statuses)[number]) : "";
  const where: Prisma.TruckWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { plateNumber: { contains: q, mode: "insensitive" } },
            { make: { contains: q, mode: "insensitive" } },
            { model: { contains: q, mode: "insensitive" } },
            { trackerId: { contains: q, mode: "insensitive" } },
            { notes: { contains: q, mode: "insensitive" } },
            {
              jobs: {
                some: {
                  status: "IN_TRANSIT",
                  OR: [
                    { driver: { fullName: { contains: q, mode: "insensitive" } } },
                    { dropoff: { name: { contains: q, mode: "insensitive" } } },
                    { pickup: { name: { contains: q, mode: "insensitive" } } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const [trucks, statusCounts, totalTrucks] = await Promise.all([
    db.truck.findMany({
      where,
      orderBy: [{ status: "asc" }, { plateNumber: "asc" }],
      include: {
        documents: true,
        services: { where: { doneAt: null } },
        jobs: { where: { status: "IN_TRANSIT" }, include: { driver: true, dropoff: true }, take: 1 },
      },
    }),
    db.truck.groupBy({ by: ["status"], _count: true }),
    db.truck.count(),
  ]);
  const count = (s: string) => statusCounts.find((c) => c.status === s)?._count ?? 0;
  const filtered = Boolean(q || status);
  const hrefForStatus = (nextStatus: string) => {
    const params = new URLSearchParams();
    if (nextStatus) params.set("status", nextStatus);
    if (q) params.set("q", q);
    const query = params.toString();
    return query ? `/trucks?${query}` : "/trucks";
  };

  return (
    <>
      <PageHeader
        title="Trucks"
        subtitle="Your fleet, its paperwork and what is due"
        actions={
          can(user.role, "trucks:edit") ? (
            <Link href="/trucks/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1">
              <i className="icon-plus" /> Add truck
            </Link>
          ) : null
        }
      />
      <FlashMessage ok={ok} error={error} />

      {totalTrucks > 0 ? (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            <Link
              href={hrefForStatus("")}
              aria-current={!status ? "page" : undefined}
              className={`${chipBase} ${!status ? chipActive : chipIdle}`}
            >
              All <strong className={!status ? "text-white" : "text-title"}>{totalTrucks}</strong>
            </Link>
            {statuses.map((s) => (
              <Link
                key={s}
                href={hrefForStatus(s)}
                aria-current={status === s ? "page" : undefined}
                className={`${chipBase} ${status === s ? chipActive : chipIdle}`}
              >
                {enumLabel(s)} <strong className={status === s ? "text-white" : "text-title"}>{count(s)}</strong>
              </Link>
            ))}
          </div>

          <div className="bg-white border border-border-color rounded-md p-4 mb-4">
            <form className="flex flex-wrap items-center gap-2">
              <input
                name="q"
                defaultValue={q}
                placeholder="Plate, make, model, driver or route"
                aria-label="Search trucks"
                className={inputClass}
                style={{ maxWidth: "18rem" }}
              />
              <select name="status" defaultValue={status} aria-label="Truck status" className={inputClass} style={{ maxWidth: "11rem" }}>
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>{enumLabel(s)}</option>
                ))}
              </select>
              <button type="submit" className={filterBtn}>Filter</button>
              {filtered ? <Link href="/trucks" className="text-xs text-default">Clear</Link> : null}
              <span className="text-xs text-default ml-auto">
                {filtered ? `${trucks.length} of ${totalTrucks} trucks` : `${totalTrucks} ${totalTrucks === 1 ? "truck" : "trucks"}`}
              </span>
            </form>
          </div>
        </>
      ) : null}

      {trucks.length === 0 ? (
        <div className="bg-white border border-border-color rounded-md p-4">
          <EmptyState icon="truck">{filtered ? "No trucks match that filter." : "No trucks yet."}</EmptyState>
        </div>
      ) : (
        <div className="kd-fleet">
          {trucks.map((t) => {
            const current = latestDocuments(t.documents);
            const expired = current.filter((d) => daysUntil(d.expiresAt) < 0).length;
            const soon = current.filter((d) => { const n = daysUntil(d.expiresAt); return n >= 0 && n <= DUE_SOON_DAYS; }).length;
            const next = t.services.filter((s) => s.dueDate).sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())[0];
            const nextState = next ? dueState(next.dueDate) : null;
            const trip = t.jobs[0];
            return (
              <Link key={t.id} href={`/trucks/${t.id}`} className="bg-white border border-border-color rounded-md p-4 kd-truck">
                <span className="flex items-start justify-between gap-2">
                  <span>
                    <span className="block text-lg font-bold text-gray-900">{t.plateNumber}</span>
                    <span className="block text-xs text-default">{[t.make, t.model, t.year].filter(Boolean).join(" ") || "—"}</span>
                  </span>
                  <StatusBadge tone={statusTone[t.status]}>{enumLabel(t.status)}</StatusBadge>
                </span>
                <TruckArt />
                <dl>
                  <div><dt>Odometer</dt><dd>{t.odometerKm.toLocaleString("en-US")} km</dd></div>
                  <div><dt>Now</dt><dd>{trip ? `${trip.driver?.fullName ?? trip.jobNumber} → ${trip.dropoff.name}` : "Not on a trip"}</dd></div>
                  <div>
                    <dt>Paperwork</dt>
                    <dd>
                      {expired ? <StatusBadge tone="danger">{expired} expired</StatusBadge> : null}{" "}
                      {soon ? <StatusBadge tone="warning">{soon} expiring soon</StatusBadge> : null}
                      {!expired && !soon ? <StatusBadge tone={t.documents.length ? "success" : "gray"}>{t.documents.length ? "All valid" : "None recorded"}</StatusBadge> : null}
                    </dd>
                  </div>
                  <div><dt>Next service</dt><dd>{next && nextState ? <>{next.title} <StatusBadge tone={nextState.tone}>{nextState.label}</StatusBadge></> : "Nothing scheduled"}</dd></div>
                </dl>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
