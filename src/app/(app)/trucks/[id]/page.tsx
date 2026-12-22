import Link from "next/link";
import { notFound } from "next/navigation";
import { AddDocumentForm, AddServiceForm, DocumentTable, ServiceTable, btn, btnPrimary } from "@/components/fleet/FleetForms";
import { HealthGauge } from "@/components/fleet/truck/HealthGauge";
import { TripChart } from "@/components/fleet/truck/TripChart";
import { TruckArt } from "@/components/fleet/truck/TruckArt";
import { TruckForm } from "@/components/fleet/TruckForm";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { StatusBadge, jobStatusTone, type Tone } from "@/components/ui/StatusBadge";
import { can, canAccess } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { addDays, enumLabel, formatDate, formatTZS, startOfDay } from "@/lib/format";
import { healthScore, runningCosts, serviceDue, tripStats, WINDOW_DAYS } from "@/lib/truck-insights";
import { setTruckStatus } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Truck" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", ON_JOB: "warning", MAINTENANCE: "danger", INACTIVE: "gray" };
const urgencyTone = { overdue: "danger", soon: "warning", ok: "gray" } as const;
const card = "bg-white border border-border-color rounded-md p-4";

function duration(from: Date | null, to: Date | null): string {
  if (!from || !to || to <= from) return "—";
  const min = Math.round((to.getTime() - from.getTime()) / 60_000);
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`;
}

function Kpi({ label, value, unit, icon, tone, hint }: { label: string; value: string | null; unit?: string; icon: string; tone: string; hint?: string }) {
  return (
    <div className="truck-kpi">
      <div className="flex items-center gap-2">
        <span className={`truck-kpi-icon bg-${tone}`}><i className={`ph-duotone ph-${icon} text-lg text-white`} /></span>
        <span className="text-xs text-title">{label}</span>
      </div>
      <div>
        <span className="text-xl font-bold text-gray-900">{value ?? "—"}</span>
        {value && unit ? <span className="text-xs text-default"> {unit}</span> : null}
        {!value && hint ? <p className="truck-hint">{hint}</p> : null}
      </div>
    </div>
  );
}

function Fact({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="truck-fact">
      <i className={`ph ph-${icon} text-xl text-default`} />
      <div>
        <div className="truck-hint">{label}</div>
        <div className="text-xs font-semibold text-title">{value}</div>
      </div>
    </div>
  );
}

export default async function TruckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/trucks");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const since = addDays(startOfDay(), -(WINDOW_DAYS - 1));
  const truckJobs = { customer: true, pickup: true, dropoff: true, driver: true } as const;

  const truck = await db.truck.findUnique({
    where: { id },
    include: { documents: { orderBy: { expiresAt: "asc" } } },
  });
  if (!truck) notFound();

  const [services, history, windowJobs, recentJobs, activeJobs, expenses] = await Promise.all([
    // Open services are fetched in full so none is missed by the score.
    db.serviceRecord.findMany({ where: { truckId: id, doneAt: null }, orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }] }),
    db.serviceRecord.findMany({ where: { truckId: id, doneAt: { not: null } }, orderBy: { doneAt: "desc" }, take: 20 }),
    db.job.findMany({
      where: { truckId: id, OR: [{ deliveredAt: { gte: since } }, { status: "IN_TRANSIT" }, { status: "DELIVERED", deliveredAt: null, scheduledAt: { gte: since } }] },
      select: { status: true, scheduledAt: true, startedAt: true, deliveredAt: true },
    }),
    db.job.findMany({ where: { truckId: id }, orderBy: { scheduledAt: "desc" }, take: 4, include: truckJobs }),
    db.job.findMany({ where: { truckId: id, status: { in: ["IN_TRANSIT", "ASSIGNED"] } }, orderBy: { scheduledAt: "asc" }, include: truckJobs }),
    db.expense.findMany({ where: { truckId: id }, select: { category: true, amount: true, litres: true, odometerKm: true, date: true } }),
  ]);

  const canTruck = can(user.role, "trucks:edit");
  const canMaint = can(user.role, "maintenance:edit");
  const canJob = can(user.role, "jobs:edit") && (truck.status === "AVAILABLE" || truck.status === "ON_JOB");
  const here = `/trucks/${truck.id}`;

  // What the truck is doing now: a trip on the road wins over one that is only assigned.
  const active = activeJobs.find((j) => j.status === "IN_TRANSIT") ?? activeJobs[0];
  const driverJob = active?.driver ? active : recentJobs.find((j) => j.driver);
  const driver = driverJob?.driver;
  const driverLabel = driverJob && driverJob === active ? "Driver assigned" : "Last driver";

  const stats = tripStats(windowJobs);
  const costs = runningCosts(expenses);
  const spent = expenses.reduce((s, e) => s + e.amount, 0);
  const health = healthScore({ ...truck, services });
  const model = [truck.make, truck.model].filter(Boolean).join(" ");

  return (
    <div className="truck-page">
      <div className="truck-bar">
        <nav aria-label="Breadcrumb" className="text-xs text-default">
          Fleet <span aria-hidden="true">/</span> <Link href="/trucks" className="text-default">Trucks</Link> <span aria-hidden="true">/</span>{" "}
          <span className="font-semibold text-title">{truck.plateNumber}{model ? ` - ${model}` : ""}</span>
        </nav>
        <div className="truck-route">
          <StatusBadge tone={statusTone[truck.status]}>● {active?.status === "IN_TRANSIT" ? "On route" : enumLabel(truck.status)}</StatusBadge>
          {active ? (
            <Link href={`/jobs/${active.id}`} className="text-xs text-title">{active.pickup.name} → {active.dropoff.name}</Link>
          ) : (
            <span className="text-xs text-default">No trip in progress</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {driver?.phone ? (
            <a href={`tel:${driver.phone.replace(/\s/g, "")}`} className={btn}><i className="ph ph-phone" /> Contact driver</a>
          ) : null}
          {canAccess(user.role, "/tracking") ? (
            <Link href={`/tracking?truck=${truck.id}`} className={btn}><i className="ph ph-map-pin" /> Live location</Link>
          ) : null}
          {canJob ? <Link href={`/jobs/new?truckId=${truck.id}`} className={btnPrimary}><i className="ph ph-clipboard-text" /> Assign job</Link> : null}
        </div>
      </div>

      <FlashMessage ok={ok} error={error} />

      <section className={`${card} truck-hero`}>
        <TruckArt />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 mb-0">{truck.plateNumber}</h1>
          <p className="text-xs text-default mb-3">{[model, truck.year].filter(Boolean).join(" · ") || "Truck"}</p>
          <div className="flex flex-wrap items-center gap-3 mb-3">
            {driver ? (
              <>
                <span className="truck-avatar" aria-hidden="true">{driver.fullName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</span>
                <div>
                  <div className="truck-hint">{driverLabel}</div>
                  <div className="text-xs font-semibold text-title">{driver.fullName}</div>
                </div>
                {driver.phone ? (
                  <a href={`tel:${driver.phone.replace(/\s/g, "")}`} className={btn}><i className="ph ph-phone" /> {driver.phone}</a>
                ) : null}
              </>
            ) : (
              <span className="text-xs text-default">No driver assigned yet.</span>
            )}
          </div>
          <div className="flex flex-wrap gap-y-2">
            <Fact icon="gauge" label="Odometer" value={`${truck.odometerKm.toLocaleString("en-US")} km`} />
            <Fact icon="gas-pump" label="Fuel type" value={truck.fuelType} />
            <Fact icon="calendar-blank" label="Added to fleet" value={formatDate(truck.createdAt)} />
            <Fact icon="money" label="Costs recorded" value={formatTZS(spent)} />
          </div>
        </div>
        <div className="truck-kpis">
          <Kpi label="Fuel efficiency" value={costs.kmPerLitre?.toFixed(1) ?? null} unit="km/L" icon="leaf" tone="success" hint="Needs 2 fuel fills with odometer" />
          <Kpi label="Total trips" value={String(stats.trips)} unit="in 30 days" icon="path" tone="info" />
          <Kpi label="Utilization" value={`${stats.utilization}%`} unit="of days" icon="clock" tone="warning" />
          <Kpi label="Cost per km" value={costs.costPerKm === null ? null : formatTZS(costs.costPerKm)} icon="money" tone="purple" hint="Needs 2 fuel fills with odometer" />
        </div>
      </section>

      <div className="truck-cols">
        {/* Maintenance overview */}
        <section className={card}>
          <h2 className="truck-title"><i className="ph ph-wrench" /> Maintenance overview</h2>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-semibold text-title mb-0">Scheduled service</h3>
            {canMaint ? <a href="#services" className="text-xs text-primary">+ Add schedule</a> : null}
          </div>
          {services.length === 0 ? <p className="text-xs text-default">Nothing scheduled.</p> : (
            <ul className="truck-list">
              {services.slice(0, 4).map((s) => {
                const due = serviceDue(s, truck.odometerKm);
                return (
                  <li key={s.id} className="truck-row">
                    <span className="text-xs text-title">{s.title}</span>
                    <StatusBadge tone={urgencyTone[due.urgency]}>{due.label}</StatusBadge>
                  </li>
                );
              })}
            </ul>
          )}
          <h3 className="text-sm font-semibold text-title mt-4 mb-2">Service history</h3>
          {history.length === 0 ? <p className="text-xs text-default mb-0">No completed services yet.</p> : (
            <ol className="truck-timeline">
              {history.slice(0, 5).map((s) => (
                <li key={s.id}>
                  <span className="text-xs text-title">{formatDate(s.doneAt)}</span>
                  <span>
                    <span className="block text-xs font-semibold text-title">{s.title}</span>
                    <span className="truck-hint">{[s.cost ? formatTZS(s.cost) : null, s.vendor].filter(Boolean).join(" · ") || "No cost recorded"}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Trip performance */}
        <section className={card}>
          <h2 className="truck-title"><i className="ph ph-chart-line" /> Trip performance <span className="truck-hint ml-auto">Last {WINDOW_DAYS} days</span></h2>
          <h3 className="text-sm font-semibold text-title mb-2">Trips delivered per day</h3>
          <TripChart days={stats.days} />
          <h3 className="text-sm font-semibold text-title mt-3 mb-2">Recent trips</h3>
          {recentJobs.length === 0 ? <p className="text-xs text-default mb-0">No jobs yet.</p> : (
            <ul className="truck-list">
              {recentJobs.map((j) => (
                <li key={j.id}>
                  <Link href={`/jobs/${j.id}`} className="truck-row">
                    <span className="min-w-0">
                      <span className="block text-xs text-title">{j.pickup.name} → {j.dropoff.name}</span>
                      <span className="truck-hint">{j.jobNumber} · {formatDate(j.scheduledAt)} · {j.customer.name}{j.status === "DELIVERED" ? ` · ${duration(j.startedAt, j.deliveredAt)}` : ""}</span>
                    </span>
                    <StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Health score */}
        <section className={`${card} truck-health`}>
          <h2 className="truck-title"><i className="ph ph-heartbeat" /> Vehicle health score</h2>
          <HealthGauge score={health.score} rating={health.rating} />
          <p className="truck-hint text-center mb-3">Based on documents, service dates and status.</p>
          <h3 className="text-sm font-semibold text-title mb-2">What needs attention</h3>
          {health.checks.length === 0 ? (
            <p className="text-xs text-default mb-0">Nothing right now. Paperwork and services are up to date.</p>
          ) : (
            <ul className="truck-list">
              {health.checks.map((c, i) => (
                <li key={i}>
                  <a href={`#${c.anchor}`} className={`truck-row is-${c.urgency}`}>
                    <span>
                      <span className="block text-xs font-semibold text-title">{c.title}</span>
                      <span className="truck-hint">{c.detail}</span>
                    </span>
                    <i className="ph ph-caret-right text-default" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section id="documents" className={card}>
        <h2 className="truck-title"><i className="ph ph-files" /> Documents</h2>
        <DocumentTable rows={truck.documents} canEdit={canMaint} returnTo={here} />
        {canMaint ? (
          <div className="mt-4 pt-4 border-t border-border-color">
            <AddDocumentForm trucks={[]} truckId={truck.id} returnTo={here} />
          </div>
        ) : null}
      </section>

      <section id="services" className={card}>
        <h2 className="truck-title"><i className="ph ph-wrench" /> Manage services</h2>
        <ServiceTable rows={[...services, ...history]} canEdit={canMaint} returnTo={here} />
        {canMaint ? (
          <div className="mt-4 pt-4 border-t border-border-color">
            <AddServiceForm trucks={[]} truckId={truck.id} returnTo={here} />
          </div>
        ) : null}
      </section>

      {canTruck ? (
        <section className={card}>
          <h2 className="truck-title"><i className="ph ph-toggle-left" /> Availability</h2>
          <form action={setTruckStatus} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={truck.id} />
            {truck.status === "ON_JOB" ? (
              <span className="text-xs text-default">On a job right now. Deliver or cancel it to change this.</span>
            ) : (
              (["AVAILABLE", "MAINTENANCE", "INACTIVE"] as const).filter((s) => s !== truck.status).map((s) => (
                <button key={s} type="submit" name="status" value={s} className={btn}>Mark {enumLabel(s).toLowerCase()}</button>
              ))
            )}
          </form>
          <details className="mt-4">
            <summary className="text-sm font-semibold text-primary cursor-pointer">Edit truck details</summary>
            <div className="mt-3">
              <TruckForm defaults={{ id: truck.id, plateNumber: truck.plateNumber, trackerId: truck.trackerId, make: truck.make, model: truck.model, year: truck.year, fuelType: truck.fuelType, odometerKm: truck.odometerKm, notes: truck.notes }} />
            </div>
          </details>
        </section>
      ) : null}
    </div>
  );
}
