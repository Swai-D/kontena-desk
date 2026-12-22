import { ConfirmButton } from "@/components/ui/ConfirmButton";
import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { todayInputValue } from "@/lib/jobs";
import { MONTH, currentMonth, shiftMonth, tripPayByDriver } from "@/lib/payroll";
import { generatePayroll, markPaid, recalcTrips, removeEntry, saveEntry, undoPaid } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payroll" };
const card = "bg-white border border-border-color rounded-md p-4";
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const small = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const num = { width: "6.5rem" } as const;

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/payroll");
  const sp = await searchParams;
  const now = currentMonth();
  const month = sp.month && MONTH.test(sp.month) && sp.month <= now ? sp.month : now;
  const canEdit = can(user.role, "payroll:edit");
  const today = todayInputValue();

  const [entries, trips] = await Promise.all([
    db.payrollEntry.findMany({ where: { month }, include: { employee: true }, orderBy: { employee: { fullName: "asc" } } }),
    tripPayByDriver(month),
  ]);
  const total = entries.reduce((n, e) => n + e.netPay, 0);
  const paid = entries.filter((e) => e.paidAt).reduce((n, e) => n + e.netPay, 0);
  const missing = await db.employee.count({ where: { status: { not: "TERMINATED" }, OR: [{ baseSalary: { gt: 0 } }, { id: { in: [...trips.keys()] } }], payroll: { none: { month } } } });

  return (
    <>
      <PageHeader title="Payroll" subtitle="Monthly salary plus trip pay, with advances and deductions" />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Link href={`/payroll?month=${shiftMonth(month, -1)}`} className={small}>← {shiftMonth(month, -1)}</Link>
        <form className="flex items-center gap-2">
          <input name="month" type="month" max={now} defaultValue={month} aria-label="Month" className={inputClass} style={{ width: "10.5rem" }} />
          <button type="submit" className={small}>Go</button>
        </form>
        {month < now ? <Link href={`/payroll?month=${shiftMonth(month, 1)}`} className={small}>{shiftMonth(month, 1)} →</Link> : null}
        {month !== now ? <Link href="/payroll" className="text-xs text-default">This month</Link> : null}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div className={card}><div className="text-xs text-default">Total net pay · {month}</div><div className="text-lg text-title font-semibold">{formatTZS(total)}</div></div>
        <div className={card}><div className="text-xs text-default">Paid</div><div className="text-lg text-title font-semibold">{formatTZS(paid)}</div></div>
        <div className={card}><div className="text-xs text-default">Still to pay</div><div className="text-lg text-title font-semibold">{formatTZS(total - paid)}</div></div>
      </div>

      {canEdit && missing > 0 ? (
        <div className={`${card} mb-4 flex flex-wrap items-center gap-3`}>
          <form action={generatePayroll}>
            <input type="hidden" name="month" value={month} />
            <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Create payroll for {month}</button>
          </form>
          <span className="text-xs text-default">{missing} {missing === 1 ? "person has" : "people have"} no entry yet. Salary is copied from their profile (not for people who have left) and trip pay from delivered jobs.</span>
        </div>
      ) : null}

      <div className={card}>
        {entries.length === 0 ? <p className="text-xs text-default mb-0">No payroll for this month yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Name</th><th className={th}>Salary</th><th className={th}>Trip pay</th><th className={th}>Allowances</th><th className={th}>Deductions</th><th className={th}>Advances</th><th className={th}>Net pay</th><th className={th}>Status</th>{canEdit ? <th className={th}>Actions</th> : null}</tr></thead>
            <tbody>{entries.map((e) => {
              const fid = `pay-${e.id}`;
              const live = trips.get(e.employeeId)?.pay ?? 0;
              const stale = !e.paidAt && live !== e.tripPay;
              const editable = canEdit && !e.paidAt;
              return (
                <tr key={e.id} className="border-b border-border-color last:border-0 align-top">
                  <td className="py-2.5 px-2 text-xs"><span className="font-semibold text-title">{e.employee.fullName}</span><br /><span className="text-default">{enumLabel(e.employee.role)}</span></td>
                  <td className="py-2.5 px-2 text-xs text-default">{formatTZS(e.baseSalary)}</td>
                  <td className="py-2.5 px-2 text-xs text-default">{formatTZS(e.tripPay)}{trips.get(e.employeeId) ? <><br />{trips.get(e.employeeId)!.trips} trips</> : null}{stale ? <><br /><span className="text-warning">Jobs now say {formatTZS(live)}</span></> : null}</td>
                  {(["allowances", "deductions", "advances"] as const).map((f) => (
                    <td key={f} className="py-2.5 px-2 text-xs text-default">
                      {editable ? <input form={fid} name={f} inputMode="numeric" defaultValue={e[f] || ""} aria-label={`${f} for ${e.employee.fullName}`} className={inputClass} style={num} /> : formatTZS(e[f])}
                    </td>
                  ))}
                  <td className="py-2.5 px-2 text-xs text-title font-semibold">{formatTZS(e.netPay)}</td>
                  <td className="py-2.5 px-2">{e.paidAt ? <StatusBadge tone="success">Paid {formatDate(e.paidAt)}</StatusBadge> : <StatusBadge tone="warning">Unpaid</StatusBadge>}</td>
                  {canEdit ? (
                    <td className="py-2.5 px-2">
                      {e.paidAt ? (
                        <form action={undoPaid}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="month" value={month} /><button type="submit" className="text-xs text-danger bg-transparent border-0 p-0 cursor-pointer">Undo payment</button></form>
                      ) : (
                        <div className="flex flex-col gap-2">
                          <form id={fid} action={saveEntry} className="flex gap-2">
                            <input type="hidden" name="id" value={e.id} /><input type="hidden" name="month" value={month} />
                            <input name="notes" defaultValue={e.notes ?? ""} placeholder="Note" aria-label={`Note for ${e.employee.fullName}`} className={inputClass} style={{ width: "8rem" }} />
                            <button type="submit" className={small}>Save</button>
                          </form>
                          <form action={markPaid} className="flex flex-wrap gap-2">
                            <input type="hidden" name="id" value={e.id} /><input type="hidden" name="month" value={month} />
                            <input name="paidAt" type="date" max={today} defaultValue={today} aria-label={`Payment date for ${e.employee.fullName}`} className={inputClass} style={{ width: "9.5rem" }} />
                            <select name="method" defaultValue="BANK_TRANSFER" aria-label={`Method for ${e.employee.fullName}`} className={inputClass} style={{ width: "9rem" }}>
                              <option value="BANK_TRANSFER">Bank transfer</option><option value="MOBILE_MONEY">Mobile money</option><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option>
                            </select>
                            <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer">Mark paid</button>
                          </form>
                          <div className="flex gap-3">
                            <form action={recalcTrips}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="month" value={month} /><button type="submit" className="text-xs text-primary bg-transparent border-0 p-0 cursor-pointer">Recalculate trip pay</button></form>
                            <form action={removeEntry}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="month" value={month} /><ConfirmButton title="Remove payroll entry?" message="This entry will be taken out of the month." className="text-xs text-danger bg-transparent border-0 p-0 cursor-pointer">Remove</ConfirmButton></form>
                          </div>
                        </div>
                      )}
                    </td>
                  ) : null}
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        <p className="text-xs text-default mt-3 mb-0">Marking a salary as paid records it under Expenses (Salaries), so reports and cash flow include it. Pay is the full monthly salary; adjust with deductions for part months.</p>
      </div>
    </>
  );
}
