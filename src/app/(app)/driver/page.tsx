import { redirect } from "next/navigation";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, jobStatusTone } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { containerSizeLabel, enumLabel, formatDate, formatTime } from "@/lib/format";
import { deliverMyTrip, startMyTrip } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "My jobs" };

const bigBtn = "bg-primary border border-primary text-white rounded-md w-full py-3 text-sm font-semibold cursor-pointer";

export default async function DriverPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/driver");
  if (!user.employeeId) redirect("/forbidden");
  const me = await db.employee.findUnique({ where: { id: user.employeeId }, select: { status: true } });
  if (me?.status !== "ACTIVE") redirect("/forbidden");
  const { ok, error } = await searchParams;

  const include = {
    customer: { select: { name: true } },
    pickup: { select: { name: true } },
    dropoff: { select: { name: true } },
    truck: { select: { plateNumber: true } },
    trailer: { select: { plateNumber: true } },
  } as const;
  const [open, recent] = await Promise.all([
    db.job.findMany({
      where: { driverId: user.employeeId, status: { in: ["ASSIGNED", "IN_TRANSIT"] } },
      orderBy: [{ status: "desc" }, { scheduledAt: "asc" }], // IN_TRANSIT first
      include,
    }),
    db.job.findMany({
      where: { driverId: user.employeeId, status: "DELIVERED" },
      orderBy: { deliveredAt: "desc" },
      take: 5,
      include,
    }),
  ]);

  return (
    <>
      <PageHeader title="My jobs" subtitle={`Hello ${user.name.split(" ")[0]}, here are your trips`} />
      <FlashMessage ok={ok} error={error} />

      {open.length === 0 ? (
        <div className="bg-white border border-border-color rounded-md p-4 mb-3" data-testid="no-jobs">
          <p className="text-sm text-default mb-0">No trips assigned to you right now. Your dispatcher will assign one.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
          {open.map((j) => (
            <div key={j.id} className="bg-white border border-border-color rounded-md p-4" data-testid="my-job">
              <div className="flex items-center justify-between mb-2">
                <span className="text-primary font-semibold">{j.jobNumber}</span>
                <StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge>
              </div>
              <p className="text-base font-semibold text-title mb-1">
                {j.pickup.name} → {j.dropoff.name}
              </p>
              <p className="text-xs text-default mb-1">
                {j.customer.name} · {containerSizeLabel(j.containerSize)}
                {j.containerNumber ? ` · ${j.containerNumber}` : ""}
              </p>
              <p className="text-xs text-default mb-1">
                Truck {j.truck?.plateNumber ?? "—"}{j.trailer ? ` · Trailer ${j.trailer.plateNumber}` : ""} · {formatDate(j.scheduledAt)}
                {j.startedAt ? ` · started ${formatTime(j.startedAt)}` : ""}
              </p>
              {j.reference ? <p className="text-xs text-default mb-1">Ref: {j.reference}</p> : null}
              {j.notes ? <p className="text-xs text-default mb-1">Note: {j.notes}</p> : null}
              <div className="mt-3">
                {j.status === "ASSIGNED" ? (
                  <form action={startMyTrip}>
                    <input type="hidden" name="id" value={j.id} />
                    <button type="submit" className={bigBtn}>Start trip</button>
                  </form>
                ) : (
                  <form action={deliverMyTrip}>
                    <input type="hidden" name="id" value={j.id} />
                    <ConfirmButton title="Container delivered?" message="Confirm only when the container has been dropped at the destination." className={bigBtn}>
                      Mark delivered
                    </ConfirmButton>
                  </form>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {recent.length > 0 ? (
        <div className="bg-white border border-border-color rounded-md p-4" data-testid="my-recent">
          <h2 className="text-lg text-title mb-3">Recently delivered</h2>
          <div className="space-y-2">
            {recent.map((j) => (
              <div key={j.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 truncate">
                  <span className="text-primary font-medium">{j.jobNumber}</span> · {j.pickup.name} → {j.dropoff.name}
                </span>
                <span className="text-default shrink-0">{j.deliveredAt ? formatDate(j.deliveredAt) : ""}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
