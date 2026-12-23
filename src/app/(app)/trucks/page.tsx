import Link from "next/link";
import { TruckArt } from "@/components/fleet/truck/TruckArt";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dueState, DUE_SOON_DAYS, latestDocuments } from "@/lib/fleet";
import { daysUntil, enumLabel } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trucks" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", ON_JOB: "warning", MAINTENANCE: "danger", INACTIVE: "gray" };

export default async function TrucksPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/trucks");
  const { ok, error } = await searchParams;
  const trucks = await db.truck.findMany({
    orderBy: { plateNumber: "asc" },
    include: {
      documents: true,
      services: { where: { doneAt: null } },
      jobs: { where: { status: "IN_TRANSIT" }, include: { driver: true, dropoff: true }, take: 1 },
    },
  });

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
      {trucks.length === 0 ? (
        <div className="bg-white border border-border-color rounded-md p-4">
          <EmptyState icon="truck">No trucks yet.</EmptyState>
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
