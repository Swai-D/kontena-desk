import Link from "next/link";
import { notFound } from "next/navigation";
import { AddDocumentForm, AddServiceForm, DocumentTable, ServiceTable, btn } from "@/components/fleet/FleetForms";
import { TruckForm } from "@/components/fleet/TruckForm";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, jobStatusTone, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { setTruckStatus } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Truck" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", ON_JOB: "warning", MAINTENANCE: "danger", INACTIVE: "gray" };
const card = "bg-white border border-border-color rounded-md p-4";

export default async function TruckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/trucks");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const truck = await db.truck.findUnique({
    where: { id },
    include: {
      documents: { orderBy: { expiresAt: "asc" } },
      services: { orderBy: [{ doneAt: { sort: "asc", nulls: "first" } }, { dueDate: "asc" }, { createdAt: "desc" }], take: 30 },
      jobs: { orderBy: { scheduledAt: "desc" }, take: 8, include: { customer: true, pickup: true, dropoff: true } },
    },
  });
  if (!truck) notFound();
  const canTruck = can(user.role, "trucks:edit");
  const canMaint = can(user.role, "maintenance:edit");
  const here = `/trucks/${truck.id}`;
  const [spent] = await Promise.all([
    db.expense.aggregate({ where: { truckId: truck.id }, _sum: { amount: true } }),
  ]);

  return (
    <>
      <PageHeader
        title={truck.plateNumber}
        subtitle={[truck.make, truck.model, truck.year].filter(Boolean).join(" ") || "Truck"}
        actions={
          <>
            <StatusBadge tone={statusTone[truck.status]}>{enumLabel(truck.status)}</StatusBadge>
            <Link href="/trucks" className={btn}>Back to trucks</Link>
          </>
        }
      />
      <FlashMessage ok={ok} error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <div className={card}><div className="text-xs text-default">Odometer</div><div className="text-lg text-title font-semibold">{truck.odometerKm.toLocaleString("en-US")} km</div></div>
        <div className={card}><div className="text-xs text-default">Fuel type</div><div className="text-lg text-title font-semibold">{truck.fuelType}</div></div>
        <div className={card}><div className="text-xs text-default">Costs recorded</div><div className="text-lg text-title font-semibold">{formatTZS(spent._sum.amount ?? 0)}</div></div>
      </div>

      <div className="flex flex-col gap-4">
        {canTruck ? (
          <div className={card}>
            <h2 className="text-lg text-title mb-3">Availability</h2>
            <form action={setTruckStatus} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={truck.id} />
              {truck.status === "ON_JOB" ? (
                <span className="text-xs text-default">On a trip right now. Deliver or cancel the job to change this.</span>
              ) : (
                <>
                  {(["AVAILABLE", "MAINTENANCE", "INACTIVE"] as const).filter((s) => s !== truck.status).map((s) => (
                    <button key={s} type="submit" name="status" value={s} className={btn}>
                      Mark {enumLabel(s).toLowerCase()}
                    </button>
                  ))}
                </>
              )}
            </form>
          </div>
        ) : null}

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Documents</h2>
          <DocumentTable rows={truck.documents} canEdit={canMaint} returnTo={here} />
          {canMaint ? (
            <div className="mt-4 pt-4 border-t border-border-color">
              <AddDocumentForm trucks={[]} truckId={truck.id} returnTo={here} />
            </div>
          ) : null}
        </div>

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Service and maintenance</h2>
          <ServiceTable rows={truck.services} canEdit={canMaint} returnTo={here} />
          {canMaint ? (
            <div className="mt-4 pt-4 border-t border-border-color">
              <AddServiceForm trucks={[]} truckId={truck.id} returnTo={here} />
            </div>
          ) : null}
        </div>

        <div className={card}>
          <h2 className="text-lg text-title mb-3">Recent jobs</h2>
          {truck.jobs.length === 0 ? (
            <p className="text-xs text-default mb-0">No jobs yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {truck.jobs.map((j) => (
                    <tr key={j.id} className="border-b border-border-color last:border-0">
                      <td className="py-2 px-2 text-xs"><Link href={`/jobs/${j.id}`} className="font-semibold text-primary">{j.jobNumber}</Link></td>
                      <td className="py-2 px-2 text-xs text-default">{formatDate(j.scheduledAt)}</td>
                      <td className="py-2 px-2 text-xs text-default">{j.customer.name}</td>
                      <td className="py-2 px-2 text-xs text-default">{j.pickup.name} → {j.dropoff.name}</td>
                      <td className="py-2 px-2"><StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {canTruck ? (
          <div>
            <h2 className="text-lg text-title mb-3">Edit truck</h2>
            <TruckForm defaults={{ id: truck.id, plateNumber: truck.plateNumber, make: truck.make, model: truck.model, year: truck.year, fuelType: truck.fuelType, odometerKm: truck.odometerKm, notes: truck.notes }} />
          </div>
        ) : null}
      </div>
    </>
  );
}
