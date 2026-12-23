import { latestDocuments } from "@/lib/fleet";
import Link from "next/link";
import { DayPicker, Empty, Kpi, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, jobStatusTone, type Tone } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { containerSizeLabel, enumLabel, formatDate, formatTZS } from "@/lib/format";
import { todayInputValue } from "@/lib/jobs";
import { parseDay, shiftDay } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Daily operations" };
const truckTone: Record<string, Tone> = { AVAILABLE: "success", ON_JOB: "warning", MAINTENANCE: "danger", INACTIVE: "gray" };

export default async function DailyOperations({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireAccess("/reports/daily-operations");
  const { day, start, end } = parseDay((await searchParams).date);
  const today = todayInputValue();
  const inDay = { gte: start, lt: end };
  const [jobs, trucks, payments, expenses, unassigned, overdueServices, expiredDocs] = await Promise.all([
    db.job.findMany({
      where: { OR: [{ scheduledAt: inDay }, { startedAt: inDay }, { deliveredAt: inDay }, ...(day === today ? [{ status: "IN_TRANSIT" as const }] : [])] },
      include: { customer: true, pickup: true, dropoff: true, truck: true, driver: true },
      orderBy: [{ status: "asc" }, { jobNumber: "asc" }],
    }),
    db.truck.findMany({ where: { status: { not: "INACTIVE" } }, orderBy: { plateNumber: "asc" } }),
    db.payment.aggregate({ where: { paidAt: inDay, reversedAt: null, invoice: { status: { not: "VOID" } } }, _sum: { amount: true }, _count: true }),
    db.expense.aggregate({ where: { date: inDay }, _sum: { amount: true }, _count: true }),
    db.job.count({ where: { status: "PENDING" } }),
    db.serviceRecord.count({ where: { doneAt: null, dueDate: { lt: new Date() } } }),
    db.truckDocument
      .findMany({ where: { truck: { status: { not: "INACTIVE" } } } })
      .then((docs) => latestDocuments(docs).filter((d) => d.expiresAt < new Date()).length),
  ]);
  const delivered = jobs.filter((j) => j.deliveredAt && j.deliveredAt >= start && j.deliveredAt < end);
  const revenue = delivered.reduce((n, j) => n + j.price + j.extraCharges, 0);
  const started = jobs.filter((j) => j.startedAt && j.startedAt >= start && j.startedAt < end).length;
  const jobsByTruck = new Map<string, number>();
  for (const j of jobs) if (j.truckId && j.status !== "CANCELLED") jobsByTruck.set(j.truckId, (jobsByTruck.get(j.truckId) ?? 0) + 1);

  return (
    <>
      <PageHeader title="Daily operations" subtitle={formatDate(start)} />
      <DayPicker base="/reports/daily-operations" day={day} today={today} prev={shiftDay(day, -1)} next={shiftDay(day, 1)} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <Kpi label="Jobs delivered" value={String(delivered.length)} sub={`${formatTZS(revenue)} revenue`} />
        <Kpi label="Trips started" value={String(started)} sub={`${jobs.filter((j) => j.status === "IN_TRANSIT").length} on the road now`} />
        <Kpi label="Money received" value={formatTZS(payments._sum.amount ?? 0)} sub={`${payments._count} payments`} />
        <Kpi label="Money spent" value={formatTZS(expenses._sum.amount ?? 0)} sub={`${expenses._count} expenses`} />
      </div>
      {unassigned || overdueServices || expiredDocs ? (
        <div className={`${card} mb-4`}>
          <h2 className="text-lg text-title mb-2">Needs attention</h2>
          <ul className="m-0 text-sm" style={{ listStyle: "disc", paddingLeft: "1rem" }}>
            {unassigned ? <li><Link href="/jobs?status=PENDING" className="text-primary">{unassigned} job{unassigned === 1 ? "" : "s"}</Link> waiting for a truck and driver</li> : null}
            {overdueServices ? <li><Link href="/maintenance" className="text-primary">{overdueServices} service{overdueServices === 1 ? "" : "s"}</Link> overdue</li> : null}
            {expiredDocs ? <li><Link href="/trucks" className="text-primary">{expiredDocs} truck document{expiredDocs === 1 ? "" : "s"}</Link> expired</li> : null}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Trucks</h2>
          {trucks.length === 0 ? <Empty>No trucks.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Truck</th><th className={th}>Status now</th><th className={th}>Jobs this day</th></tr></thead>
              <tbody>{trucks.map((t) => (
                <tr key={t.id} className="border-b border-border-color last:border-0">
                  <td className="py-2.5 px-2 text-xs"><Link href={`/trucks/${t.id}`} className="font-semibold text-primary">{t.plateNumber}</Link></td>
                  <td className="py-2.5 px-2"><StatusBadge tone={truckTone[t.status]}>{enumLabel(t.status)}</StatusBadge></td>
                  <td className={td}>{jobsByTruck.get(t.id) ?? 0}</td>
                </tr>))}</tbody>
            </table></div>
          )}
        </div>
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Jobs</h2>
          {jobs.length === 0 ? <Empty>No jobs scheduled, started or delivered on this day.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Job</th><th className={th}>Customer</th><th className={th}>Route</th><th className={th}>Truck / driver</th><th className={th}>Amount</th><th className={th}>Status</th></tr></thead>
              <tbody>{jobs.map((j) => (
                <tr key={j.id} className="border-b border-border-color last:border-0 align-top">
                  <td className="py-2.5 px-2 text-xs"><Link href={`/jobs/${j.id}`} className="font-semibold text-primary">{j.jobNumber}</Link></td>
                  <td className="py-2.5 px-2 text-xs text-title">{j.customer.name}</td>
                  <td className={td}>{j.pickup.name} → {j.dropoff.name} · {containerSizeLabel(j.containerSize)}</td>
                  <td className={td}>{j.truck?.plateNumber ?? "Unassigned"}{j.driver ? ` · ${j.driver.fullName}` : ""}</td>
                  <td className="py-2.5 px-2 text-xs text-title">{formatTZS(j.price + j.extraCharges)}</td>
                  <td className="py-2.5 px-2"><StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge></td>
                </tr>))}</tbody>
            </table></div>
          )}
        </div>
      </div>
    </>
  );
}
