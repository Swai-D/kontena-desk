import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffForm } from "@/components/fleet/StaffForm";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS, startOfMonth } from "@/lib/format";
import { setEmployeeStatus } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Employee" };

const tone: Record<string, Tone> = { ACTIVE: "success", ON_LEAVE: "warning", TERMINATED: "gray" };
const card = "bg-white border border-border-color rounded-md p-4";
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const iso = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(d) : undefined);

export default async function StaffMemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireAccess("/staff");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const p = await db.employee.findUnique({ where: { id } });
  if (!p) notFound();
  const from = startOfMonth();
  const [trips, att] = await Promise.all([
    db.job.aggregate({ where: { driverId: p.id, status: "DELIVERED", deliveredAt: { gte: from } }, _count: true, _sum: { driverTripPay: true } }),
    db.attendance.groupBy({ by: ["status"], where: { employeeId: p.id, date: { gte: new Date(Date.UTC(from.getFullYear(), from.getMonth(), 1)) } }, _count: true }),
  ]);
  const days = (s: string) => att.find((a) => a.status === s)?._count ?? 0;
  const tripPay = trips._sum.driverTripPay ?? 0;

  return (
    <>
      <PageHeader
        title={p.fullName}
        subtitle={`${enumLabel(p.role)}${p.hiredAt ? ` · hired ${formatDate(p.hiredAt)}` : ""}`}
        actions={<><StatusBadge tone={tone[p.status]}>{enumLabel(p.status)}</StatusBadge><Link href="/staff" className={btn}>Back to staff</Link></>}
      />
      <FlashMessage ok={ok} error={error} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <div className={card}><div className="text-xs text-default">Salary / month</div><div className="text-lg text-title font-semibold">{formatTZS(p.baseSalary)}</div></div>
        <div className={card}><div className="text-xs text-default">Trips delivered this month</div><div className="text-lg text-title font-semibold">{trips._count} · {formatTZS(tripPay)}</div></div>
        <div className={card}><div className="text-xs text-default">Attendance this month</div><div className="text-sm text-title">{days("PRESENT")} present · {days("ABSENT")} absent · {days("LEAVE")} leave · {days("OFF_DAY")} off</div></div>
      </div>
      <div className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Status</h2>
          <form action={setEmployeeStatus} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={p.id} />
            {(["ACTIVE", "ON_LEAVE", "TERMINATED"] as const).filter((s) => s !== p.status).map((s) => (
              <button key={s} type="submit" name="status" value={s} className={btn}>Mark {enumLabel(s).toLowerCase()}</button>
            ))}
          </form>
        </div>
        <div>
          <h2 className="text-lg text-title mb-3">Edit details</h2>
          <StaffForm defaults={{ id: p.id, fullName: p.fullName, role: p.role, phone: p.phone, licenceNumber: p.licenceNumber, licenceExpiry: iso(p.licenceExpiry), baseSalary: p.baseSalary, perTripPay: p.perTripPay, hiredAt: iso(p.hiredAt), notes: p.notes }} />
        </div>
      </div>
    </>
  );
}
