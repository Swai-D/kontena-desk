import { JobSteps } from "@/components/jobs/JobSteps";
import { JobMap } from "@/components/maps/JobMap";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, jobStatusTone } from "@/components/ui/StatusBadge";
import { can, canAccess } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { point } from "@/lib/geo";
import { mapsConfig } from "@/lib/maps-config";
import { whatsappLink } from "@/lib/whatsapp";
import { vehicleShareForJob } from "@/lib/vehicle-share";
import { containerSizeLabel, enumLabel, formatDate, formatTime, formatTZS } from "@/lib/format";
import { assignJob, cancelJob, deliverJob, startJob, updateJobDetails } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Job" };

const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const btnPrimary = "btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1 cursor-pointer";
const lbl = "text-xs text-default mb-1 block";

export default async function JobPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireAccess("/jobs");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const job = await db.job.findUnique({
    where: { id },
    include: { customer: true, pickup: true, dropoff: true, truck: true, trailer: true, driver: true },
  });
  if (!job) notFound();

  const from = point(job.pickup);
  const to = point(job.dropoff);
  const canEdit = can(user.role, "jobs:edit");
  const canPrice = can(user.role, "jobs:price");
  const open = job.status === "PENDING" || job.status === "ASSIGNED" || job.status === "IN_TRANSIT";
  const canAssign = canEdit && (job.status === "PENDING" || job.status === "ASSIGNED");

  const [trucks, trailers, drivers] = canAssign
    ? await Promise.all([
        db.truck.findMany({ where: { status: { in: ["AVAILABLE", "ON_JOB"] } }, orderBy: { plateNumber: "asc" } }),
        db.trailer.findMany({ where: { OR: [{ status: "AVAILABLE" }, ...(job.trailerId ? [{ id: job.trailerId }] : [])] }, orderBy: { plateNumber: "asc" } }),
        db.employee.findMany({ where: { role: "DRIVER", status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
      ])
    : [[], [], []];
  const share = job.truckId && (job.status === "ASSIGNED" || job.status === "IN_TRANSIT") ? await vehicleShareForJob(job.id) : null;

  const waLink =
    job.driver && (job.status === "ASSIGNED" || job.status === "IN_TRANSIT")
      ? whatsappLink(
          job.driver.phone,
          [
            `Hi ${job.driver.fullName.split(" ")[0]}, new trip ${job.jobNumber}:`,
            `${job.pickup.name} → ${job.dropoff.name}`,
            `${job.customer.name} · ${containerSizeLabel(job.containerSize)}${job.containerNumber ? ` · ${job.containerNumber}` : ""}`,
            `Truck ${job.truck?.plateNumber ?? "—"}${job.trailer ? ` · Trailer ${job.trailer.plateNumber}` : ""} · ${formatDate(job.scheduledAt)}`,
            job.notes ? `Note: ${job.notes}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        )
      : null;

  const rows: [string, React.ReactNode][] = [
    ["Customer", job.customer.name],
    ["Route", `${job.pickup.name} → ${job.dropoff.name}`],
    ["Container", `${containerSizeLabel(job.containerSize)}${job.containerNumber ? ` · ${job.containerNumber}` : ""}`],
    ["Reference", job.reference ?? "—"],
    ["Job date", formatDate(job.scheduledAt)],
    ["Truck", job.truck?.plateNumber ?? "Not assigned"],
    ["Trailer", job.trailer ? <Link key="tr" href={`/trailers/${job.trailer.id}`} className="text-primary">{job.trailer.plateNumber}</Link> : job.truck ? "Not recorded" : "Not assigned"],
    ["Driver", job.driver ? `${job.driver.fullName} (trip pay ${formatTZS(job.driverTripPay)})` : "Not assigned"],
    ["Started", job.startedAt ? `${formatDate(job.startedAt)} ${formatTime(job.startedAt)}` : "—"],
    ["Delivered", job.deliveredAt ? `${formatDate(job.deliveredAt)} ${formatTime(job.deliveredAt)}` : "—"],
    ["Price", formatTZS(job.price)],
    ["Extra charges", formatTZS(job.extraCharges)],
    ["Total", <strong key="t">{formatTZS(job.price + job.extraCharges)}</strong>],
    ["Notes", job.notes ?? "—"],
  ];

  return (
    <>
      <PageHeader
        title={job.jobNumber}
        subtitle={`${job.customer.name} · ${job.pickup.name} → ${job.dropoff.name}`}
        actions={
          <>
            <StatusBadge tone={jobStatusTone[job.status]}>{enumLabel(job.status)}</StatusBadge>
            <Link href="/jobs" className={btn}>Back to jobs</Link>
          </>
        }
      />
      <FlashMessage ok={ok} error={error} />
      <JobSteps status={job.status} />

      <div className="bg-white border border-border-color rounded-md p-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-lg text-title mb-0">Trip route</h2>
          {job.truckId && open && canAccess(user.role, "/tracking") ? (
            <Link href={`/tracking?truck=${job.truckId}`} className={btn}><i className="ph ph-map-pin" /> Track truck live</Link>
          ) : null}
        </div>
        {from && to ? (
          <JobMap config={mapsConfig()} trip={{ key: job.id, pickup: { name: job.pickup.name, at: from }, dropoff: { name: job.dropoff.name, at: to } }} />
        ) : (
          <p className="text-xs text-default mb-0">Add coordinates to the pickup and drop-off in <Link href="/locations" className="text-primary">Locations</Link> to see the route.</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-border-color rounded-md p-4">
          <h2 className="text-lg text-title mb-3">Details</h2>
          <dl className="m-0">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2 border-b border-border-color last:border-0 text-sm">
                <dt className="text-default font-normal">{k}</dt>
                <dd className="text-title m-0 text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-col gap-4">
          {canEdit && open ? (
            <div className="bg-white border border-border-color rounded-md p-4">
              <h2 className="text-lg text-title mb-3">Next step</h2>
              <div className="flex flex-wrap gap-2">
                {job.status === "ASSIGNED" ? (
                  <form action={startJob}>
                    <input type="hidden" name="id" value={job.id} />
                    <button type="submit" className={btnPrimary}>Start trip</button>
                  </form>
                ) : null}
                {job.status === "IN_TRANSIT" ? (
                  <form action={deliverJob}>
                    <input type="hidden" name="id" value={job.id} />
                    <button type="submit" className={btnPrimary}>Mark delivered</button>
                  </form>
                ) : null}
                {waLink ? (
                  <a href={waLink} target="_blank" rel="noopener noreferrer" className={btn}>
                    Send to driver on WhatsApp
                  </a>
                ) : null}
                {share ? (
                  <a href={share.link} target="_blank" rel="noopener noreferrer" className={btn} title="Truck, trailer, driver, licence, phone and capacity">
                    <i className="ph ph-whatsapp-logo" /> Share vehicle details
                  </a>
                ) : null}
                {job.status === "PENDING" ? <span className="text-xs text-default">Assign a truck and driver below to continue.</span> : null}
                <form action={cancelJob}>
                  <input type="hidden" name="id" value={job.id} />
                  <ConfirmButton title="Cancel this job?" message="The job will be marked as cancelled." className={btn}>Cancel job</ConfirmButton>
                </form>
              </div>
            </div>
          ) : null}

          {canAssign ? (
            <div className="bg-white border border-border-color rounded-md p-4">
              <h2 className="text-lg text-title mb-3">{job.truckId ? "Change truck, trailer or driver" : "Assign truck, trailer and driver"}</h2>
              <form action={assignJob} className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                <input type="hidden" name="id" value={job.id} />
                <div>
                  <label htmlFor="truckId" className={lbl}>Truck</label>
                  <select id="truckId" name="truckId" required defaultValue={job.truckId ?? ""} className={inputClass}>
                    <option value="">Select truck…</option>
                    {trucks.map((t) => <option key={t.id} value={t.id}>{t.plateNumber}{t.status === "ON_JOB" ? " (on a trip)" : ""}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="trailerId" className={lbl}>Trailer</label>
                  <select id="trailerId" name="trailerId" defaultValue={job.trailerId ?? ""} className={inputClass}>
                    <option value="">No trailer recorded</option>
                    {trailers.map((t) => <option key={t.id} value={t.id}>{t.plateNumber}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="driverId" className={lbl}>Driver</label>
                  <select id="driverId" name="driverId" required defaultValue={job.driverId ?? ""} className={inputClass}>
                    <option value="">Select driver…</option>
                    {drivers.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <button type="submit" className={btnPrimary}>Save assignment</button>
                </div>
              </form>
            </div>
          ) : null}

          {canEdit && job.status !== "CANCELLED" ? (
            <div className="bg-white border border-border-color rounded-md p-4">
              <h2 className="text-lg text-title mb-3">Edit details</h2>
              <form action={updateJobDetails} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input type="hidden" name="id" value={job.id} />
                <div>
                  <label htmlFor="containerNumber" className={lbl}>Container number</label>
                  <input id="containerNumber" name="containerNumber" defaultValue={job.containerNumber ?? ""} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="reference" className={lbl}>Reference</label>
                  <input id="reference" name="reference" defaultValue={job.reference ?? ""} className={inputClass} />
                </div>
                {canPrice ? (
                  <div>
                    <label htmlFor="extraCharges" className={lbl}>Extra charges (waiting, penalties)</label>
                    <input id="extraCharges" name="extraCharges" inputMode="numeric" defaultValue={job.extraCharges || ""} className={inputClass} />
                  </div>
                ) : null}
                <div className={canPrice ? "" : "md:col-span-2"}>
                  <label htmlFor="notes" className={lbl}>Notes</label>
                  <input id="notes" name="notes" defaultValue={job.notes ?? ""} className={inputClass} />
                </div>
                <div className="md:col-span-2">
                  <button type="submit" className={btn}>Save details</button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
