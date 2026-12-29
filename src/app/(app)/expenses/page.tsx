import { AddPanel } from "@/components/ui/AddPanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { Metric } from "@/components/ui/Metric";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import Link from "next/link";
import { ExpenseForm } from "@/components/fleet/ExpenseForm";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";
import type { Prisma } from "@/generated/prisma/client";
import { deleteExpense } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };

const cats = ["FUEL", "REPAIRS", "TYRES", "TOLLS_PARKING", "DRIVER_ALLOWANCE", "OFFICE", "INSURANCE_LICENCE", "SALARIES", "TRAILER_RENT", "OTHER"] as const;
const PAGE_SIZE = 30;
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const card = "bg-white border border-border-color rounded-md p-4";

type P = { from?: string; to?: string; category?: string; truckId?: string; page?: string; ok?: string; error?: string };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<P> }) {
  const user = await requireAccess("/expenses");
  const sp = await searchParams;
  const today = todayInputValue();
  const from = sp.from ?? `${today.slice(0, 8)}01`;
  const to = sp.to ?? today;
  const category = sp.category ?? "";
  const truckId = sp.truckId ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const f = parseLocalDate(from);
  const t = parseLocalDate(to);

  const where: Prisma.ExpenseWhereInput = {
    ...(f || t ? { date: { ...(f ? { gte: f } : {}), ...(t ? { lt: new Date(t.getTime() + 86_400_000) } : {}) } } : {}),
    ...((cats as readonly string[]).includes(category) ? { category: category as (typeof cats)[number] } : {}),
    ...(truckId ? { truckId } : {}),
  };
  const canAdd = can(user.role, "expenses:edit");
  const canDelete = can(user.role, "expenses:delete");

  const [rows, total, sum, byCat, fuel, trucks, employees] = await Promise.all([
    db.expense.findMany({ where, include: { truck: true, employee: true }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.expense.count({ where }),
    db.expense.aggregate({ where, _sum: { amount: true } }),
    db.expense.groupBy({ by: ["category"], where, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } } }),
    db.expense.aggregate({ where: { ...where, category: "FUEL" }, _sum: { amount: true, litres: true } }),
    db.truck.findMany({ orderBy: { plateNumber: "asc" }, select: { id: true, plateNumber: true } }),
    db.employee.findMany({ where: { status: { not: "TERMINATED" } }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const litres = fuel._sum.litres ?? 0;
  const link = (p: number) => `/expenses?${new URLSearchParams({ from, to, category, truckId, page: String(p) })}`;

  return (
    <>
      <PageHeader title="Expenses" subtitle="Fuel, repairs, tolls and everything else you pay for" />
      <FlashMessage ok={sp.ok} error={sp.error} />
      {canAdd ? <AddPanel title="Record an expense" hint="Fuel, repairs, tolls and other costs"><ExpenseForm trucks={trucks.map((x) => ({ id: x.id, name: x.plateNumber }))} employees={employees.map((x) => ({ id: x.id, name: x.fullName }))} today={today} /></AddPanel> : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <Metric label="Total in this period" value={<>{formatTZS(sum._sum.amount ?? 0)}</>} icon="money" tone="primary" />
        <Metric label="Fuel" value={<>{formatTZS(fuel._sum.amount ?? 0)}</>} sub={<>{litres ? `${litres.toLocaleString("en-US", { maximumFractionDigits: 1 })} L · avg ${formatTZS((fuel._sum.amount ?? 0) / litres)} per litre` : "No litres recorded"}</>} icon="gas-pump" tone="orange" />
        <div className={card}><div className="text-xs text-default mb-1">By category</div>{byCat.length === 0 ? <span className="text-xs text-default">Nothing recorded.</span> : byCat.slice(0, 4).map((c) => <div key={c.category} className="text-xs text-title flex justify-between"><span>{enumLabel(c.category)}</span><span>{formatTZS(c._sum.amount ?? 0)}</span></div>)}</div>
      </div>

      <div className={card}>
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <input name="from" type="date" defaultValue={from} aria-label="From date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <input name="to" type="date" defaultValue={to} aria-label="To date" className={inputClass} style={{ maxWidth: "10rem" }} />
          <select name="category" defaultValue={category} aria-label="Category" className={inputClass} style={{ maxWidth: "12rem" }}>
            <option value="">All categories</option>
            {cats.map((c) => <option key={c} value={c}>{enumLabel(c)}</option>)}
          </select>
          <select name="truckId" defaultValue={truckId} aria-label="Truck" className={inputClass} style={{ maxWidth: "10rem" }}>
            <option value="">All trucks</option>
            {trucks.map((x) => <option key={x.id} value={x.id}>{x.plateNumber}</option>)}
          </select>
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Filter</button>
          <Link href="/expenses" className="text-xs text-default">This month</Link>
        </form>
        {rows.length === 0 ? <EmptyState icon="gas-pump">No expenses in this period.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-default border-b border-border-color"><th className={th}>Date</th><th className={th}>Category</th><th className={th}>Details</th><th className={th}>Truck</th><th className={th}>Amount</th>{canDelete ? <th className={th}>Actions</th> : null}</tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="border-b border-border-color last:border-0 align-top">
                    <td className="py-2.5 px-2 text-xs text-default">{formatDate(e.date)}</td>
                    <td className="py-2.5 px-2 text-xs text-title">{enumLabel(e.category)}<br /><span className="text-default">{enumLabel(e.paymentMethod)}</span></td>
                    <td className="py-2.5 px-2 text-xs text-default">
                      {e.litres ? <>{e.litres} L{e.station ? ` at ${e.station}` : ""} · {formatTZS(e.amount / e.litres)}/L<br /></> : null}
                      {e.description ?? ""}{e.employee ? ` · ${e.employee.fullName}` : ""}{e.receiptRef ? ` · receipt ${e.receiptRef}` : ""}
                      {!e.litres && !e.description && !e.employee && !e.receiptRef ? "—" : ""}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-default">{e.truck?.plateNumber ?? "—"}</td>
                    <td className="py-2.5 px-2 text-xs text-title">{formatTZS(e.amount)}</td>
                    {canDelete ? (
                      <td className="py-2.5 px-2">
                        <form action={deleteExpense}><input type="hidden" name="id" value={e.id} /><ConfirmButton title="Delete this expense?" message="It will be removed from your records." className="text-xs text-danger bg-transparent border-0 p-0 cursor-pointer">Delete</ConfirmButton></form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 ? (
          <div className="flex items-center justify-between mt-3 text-xs text-default">
            <span>{total} expenses · page {page} of {pages}</span>
            <span className="flex gap-2">
              {page > 1 ? <Link href={link(page - 1)} className="btn-sm bg-white border border-border-color text-gray-900">Previous</Link> : null}
              {page < pages ? <Link href={link(page + 1)} className="btn-sm bg-white border border-border-color text-gray-900">Next</Link> : null}
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}
