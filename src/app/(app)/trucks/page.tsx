import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dueState, DUE_SOON_DAYS } from "@/lib/fleet";
import { daysUntil, enumLabel } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trucks" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", ON_JOB: "warning", MAINTENANCE: "danger", INACTIVE: "gray" };
const th = "text-left py-2 px-2 font-semibold text-gray-900";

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
      <div className="bg-white border border-border-color rounded-md p-4">
        {trucks.length === 0 ? (
          <p className="text-xs text-default mb-0">No trucks yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className={th}>Truck</th>
                  <th className={th}>Status</th>
                  <th className={th}>Odometer</th>
                  <th className={th}>Now</th>
                  <th className={th}>Paperwork</th>
                  <th className={th}>Next service</th>
                </tr>
              </thead>
              <tbody>
                {trucks.map((t) => {
                  const expired = t.documents.filter((d) => daysUntil(d.expiresAt) < 0).length;
                  const soon = t.documents.filter((d) => { const n = daysUntil(d.expiresAt); return n >= 0 && n <= DUE_SOON_DAYS; }).length;
                  const next = t.services.filter((s) => s.dueDate).sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())[0];
                  const nextState = next ? dueState(next.dueDate) : null;
                  const trip = t.jobs[0];
                  return (
                    <tr key={t.id} className="border-b border-border-color last:border-0 align-top">
                      <td className="py-2.5 px-2 text-xs">
                        <Link href={`/trucks/${t.id}`} className="font-semibold text-primary">{t.plateNumber}</Link>
                        <br />
                        <span className="text-default">{[t.make, t.model, t.year].filter(Boolean).join(" ") || "—"}</span>
                      </td>
                      <td className="py-2.5 px-2"><StatusBadge tone={statusTone[t.status]}>{enumLabel(t.status)}</StatusBadge></td>
                      <td className="py-2.5 px-2 text-xs text-default">{t.odometerKm.toLocaleString("en-US")} km</td>
                      <td className="py-2.5 px-2 text-xs text-default">
                        {trip ? <>{trip.jobNumber}<br />{trip.driver?.fullName} → {trip.dropoff.name}</> : "—"}
                      </td>
                      <td className="py-2.5 px-2">
                        {expired ? <StatusBadge tone="danger">{expired} expired</StatusBadge> : null}{" "}
                        {soon ? <StatusBadge tone="warning">{soon} expiring soon</StatusBadge> : null}
                        {!expired && !soon ? <StatusBadge tone={t.documents.length ? "success" : "gray"}>{t.documents.length ? "All valid" : "None recorded"}</StatusBadge> : null}
                      </td>
                      <td className="py-2.5 px-2 text-xs">
                        {next && nextState ? <><span className="text-title">{next.title}</span><br /><StatusBadge tone={nextState.tone}>{nextState.label}</StatusBadge></> : <span className="text-default">Nothing scheduled</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
