import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel } from "@/lib/format";
import { parseDayOnly, todayInputValue } from "@/lib/jobs";
import { saveAttendance } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Attendance" };

const th = "text-left py-2 px-2 font-semibold text-gray-900";
const statuses = ["PRESENT", "ABSENT", "LEAVE", "OFF_DAY"] as const;
const shift = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string; prefill?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/attendance");
  const sp = await searchParams;
  const today = todayInputValue();
  const requested = sp.date && parseDayOnly(sp.date) ? sp.date : today;
  const day = requested > today ? today : requested;
  const canEdit = can(user.role, "attendance:edit");

  const [people, records] = await Promise.all([
    db.employee.findMany({ where: { status: { not: "TERMINATED" } }, orderBy: [{ role: "asc" }, { fullName: "asc" }] }),
    db.attendance.findMany({ where: { date: parseDayOnly(day)! } }),
  ]);
  const byPerson = new Map(records.map((r) => [r.employeeId, r]));
  const count = (s: string) => records.filter((r) => r.status === s && people.some((p) => p.id === r.employeeId)).length;
  const notRecorded = people.filter((p) => !byPerson.has(p.id)).length;
  const prefill = sp.prefill === "present";

  return (
    <>
      <PageHeader title="Attendance" subtitle="Who came to work, day by day" />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="bg-white border border-border-color rounded-md p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Link href={`/attendance?date=${shift(day, -1)}`} className="btn-sm bg-white border border-border-color text-gray-900">← Previous day</Link>
          <form className="flex items-center gap-2">
            <input name="date" type="date" max={today} defaultValue={day} aria-label="Date" className={inputClass} style={{ width: "10.5rem" }} />
            <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Go</button>
          </form>
          {day < today ? <Link href={`/attendance?date=${shift(day, 1)}`} className="btn-sm bg-white border border-border-color text-gray-900">Next day →</Link> : null}
          {day !== today ? <Link href="/attendance" className="text-xs text-default">Today</Link> : null}
        </div>
        <p className="text-xs text-default">
          {count("PRESENT")} present · {count("ABSENT")} absent · {count("LEAVE")} on leave · {count("OFF_DAY")} off day · {notRecorded} not recorded
        </p>
        {people.length === 0 ? (
          <p className="text-xs text-default mb-0">No active staff yet.</p>
        ) : (
          <form action={saveAttendance}>
            <input type="hidden" name="date" value={day} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-default border-b border-border-color">
                    <th className={th}>Name</th><th className={th}>Status</th><th className={th}>In</th><th className={th}>Out</th><th className={th}>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => {
                    const r = byPerson.get(p.id);
                    const current = r?.status ?? (prefill ? "PRESENT" : "");
                    return (
                      <tr key={`${day}-${p.id}-${current}`} className="border-b border-border-color last:border-0">
                        <td className="py-2 px-2 text-xs"><span className="font-semibold text-title">{p.fullName}</span><br /><span className="text-default">{enumLabel(p.role)}{p.status === "ON_LEAVE" ? " · on leave" : ""}</span></td>
                        <td className="py-2 px-2">
                          <input type="hidden" name="employeeId" value={p.id} />
                          <select name={`status_${p.id}`} defaultValue={current} disabled={!canEdit} aria-label={`Status of ${p.fullName}`} className={inputClass} style={{ width: "9rem" }}>
                            <option value="">Not recorded</option>
                            {statuses.map((s) => <option key={s} value={s}>{enumLabel(s)}</option>)}
                          </select>
                        </td>
                        <td className="py-2 px-2"><input name={`in_${p.id}`} type="time" defaultValue={r?.checkIn ?? ""} disabled={!canEdit} aria-label={`Check-in of ${p.fullName}`} className={inputClass} style={{ width: "7.5rem" }} /></td>
                        <td className="py-2 px-2"><input name={`out_${p.id}`} type="time" defaultValue={r?.checkOut ?? ""} disabled={!canEdit} aria-label={`Check-out of ${p.fullName}`} className={inputClass} style={{ width: "7.5rem" }} /></td>
                        <td className="py-2 px-2"><input name={`notes_${p.id}`} defaultValue={r?.notes ?? ""} disabled={!canEdit} aria-label={`Note for ${p.fullName}`} className={inputClass} style={{ minWidth: "10rem" }} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {canEdit ? (
              <div className="flex flex-wrap items-center gap-2 mt-4">
                <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Save attendance</button>
                {notRecorded > 0 && !prefill ? <Link href={`/attendance?date=${day}&prefill=present`} className="text-xs text-default">Fill the blanks as present</Link> : null}
              </div>
            ) : null}
          </form>
        )}
      </div>
    </>
  );
}
