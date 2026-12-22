import { DayPicker, Empty, Kpi, card, td, th } from "@/components/reports/parts";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { todayInputValue } from "@/lib/jobs";
import { parseDay, shiftDay } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff daily report" };
const tone: Record<string, Tone> = { PRESENT: "success", ABSENT: "danger", LEAVE: "warning", OFF_DAY: "gray" };

export default async function StaffDaily({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireAccess("/reports/staff-daily");
  const { day, start, end } = parseDay((await searchParams).date);
  const [people, att, delivered] = await Promise.all([
    db.employee.findMany({ where: { status: { not: "TERMINATED" } }, orderBy: [{ role: "asc" }, { fullName: "asc" }] }),
    db.attendance.findMany({ where: { date: new Date(`${day}T00:00:00Z`) } }),
    db.job.findMany({ where: { status: "DELIVERED", deliveredAt: { gte: start, lt: end }, driverId: { not: null } }, select: { driverId: true, driverTripPay: true } }),
  ]);
  const byAtt = new Map(att.map((a) => [a.employeeId, a]));
  const trips = new Map<string, { n: number; pay: number }>();
  for (const j of delivered) { const t = trips.get(j.driverId!) ?? { n: 0, pay: 0 }; t.n += 1; t.pay += j.driverTripPay; trips.set(j.driverId!, t); }
  const count = (s: string) => people.filter((p) => byAtt.get(p.id)?.status === s).length;
  const missing = people.filter((p) => !byAtt.has(p.id)).length;
  const today = todayInputValue();

  return (
    <>
      <PageHeader title="Staff daily report" subtitle={formatDate(start)} />
      <DayPicker base="/reports/staff-daily" day={day} today={today} prev={shiftDay(day, -1)} next={shiftDay(day, 1)} />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-4">
        <Kpi label="Present" value={String(count("PRESENT"))} />
        <Kpi label="Absent" value={String(count("ABSENT"))} />
        <Kpi label="On leave" value={String(count("LEAVE"))} />
        <Kpi label="Off day" value={String(count("OFF_DAY"))} />
        <Kpi label="Not recorded" value={String(missing)} sub={missing ? "Record them under Attendance" : undefined} />
      </div>
      <div className={card}>
        {people.length === 0 ? <Empty>No active staff.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Name</th><th className={th}>Role</th><th className={th}>Attendance</th><th className={th}>In / out</th><th className={th}>Trips delivered</th><th className={th}>Trip pay earned</th><th className={th}>Note</th></tr></thead>
            <tbody>{people.map((p) => {
              const a = byAtt.get(p.id); const t = trips.get(p.id);
              return (
                <tr key={p.id} className="border-b border-border-color last:border-0">
                  <td className="py-2.5 px-2 text-xs text-title">{p.fullName}</td>
                  <td className={td}>{enumLabel(p.role)}</td>
                  <td className="py-2.5 px-2">{a ? <StatusBadge tone={tone[a.status]}>{enumLabel(a.status)}</StatusBadge> : <StatusBadge tone="gray">Not recorded</StatusBadge>}</td>
                  <td className={td}>{a?.checkIn || a?.checkOut ? `${a.checkIn ?? "—"} – ${a.checkOut ?? "—"}` : "—"}</td>
                  <td className={td}>{p.role === "DRIVER" ? (t?.n ?? 0) : "—"}</td>
                  <td className={td}>{p.role === "DRIVER" ? formatTZS(t?.pay ?? 0) : "—"}</td>
                  <td className={td}>{a?.notes ?? ""}</td>
                </tr>);
            })}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
