import Link from "next/link";
import { notFound } from "next/navigation";
import { TrailerForm } from "@/components/fleet/TrailerForm";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, jobStatusTone, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel, formatDate, formatTZS } from "@/lib/format";
import { currentMonth } from "@/lib/payroll";
import { recordRent, setTrailerStatus, undoRent } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trailer" };

const statusTone: Record<string, Tone> = { AVAILABLE: "success", MAINTENANCE: "danger", RETURNED: "gray" };
const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const btnPrimary = "btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1 cursor-pointer";
const lbl = "text-xs text-default mb-1 block";
const th = "text-left text-xs font-semibold text-default px-3 py-2 border-b border-border-color whitespace-nowrap";
const td = "px-3 py-2 text-sm border-b border-border-color";
const dayInDar = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(d);

export default async function TrailerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/trailers");
  const { id } = await params;
  const { ok, error } = await searchParams;
  const trailer = await db.trailer.findUnique({
    where: { id },
    include: {
      owner: true,
      rentPayments: { orderBy: { month: "desc" }, take: 12, include: { expense: { select: { paymentMethod: true, receiptRef: true } } } },
      jobs: { orderBy: { scheduledAt: "desc" }, take: 10, include: { truck: { select: { plateNumber: true } }, driver: { select: { fullName: true } }, pickup: { select: { name: true } }, dropoff: { select: { name: true } } } },
    },
  });
  if (!trailer) notFound();

  const canEdit = can(user.role, "trailers:edit");
  const canPay = can(user.role, "expenses:edit");
  const canUndo = can(user.role, "expenses:delete");
  const month = currentMonth();
  const paidThisMonth = trailer.rentPayments.some((p) => p.month === month);
  const onTrip = trailer.jobs.find((j) => j.status === "IN_TRANSIT");
  const owners = canEdit ? await db.trailerOwner.findMany({ where: { OR: [{ isActive: true }, { id: trailer.ownerId }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [];

  const rows: [string, React.ReactNode][] = [
    ["Owner", `${trailer.owner.name}${trailer.owner.phone ? ` · ${trailer.owner.phone}` : ""}`],
    ["Type", trailer.trailerType ?? "—"],
    ["Load capacity", trailer.capacityTons ? `${trailer.capacityTons} tons` : "—"],
    ["Monthly rent", formatTZS(trailer.monthlyRent)],
    ["Rented since", trailer.rentFrom ? formatDate(trailer.rentFrom) : "—"],
    ["Rent for " + month, paidThisMonth ? <StatusBadge key="p" tone="success">Recorded</StatusBadge> : trailer.status === "RETURNED" ? "—" : <StatusBadge key="p" tone="warning">Not recorded</StatusBadge>],
    ["Notes", trailer.notes ?? "—"],
  ];

  return (
    <>
      <PageHeader
        title={trailer.plateNumber}
        subtitle={`Trailer · ${trailer.owner.name}`}
        actions={
          <>
            <StatusBadge tone={onTrip ? "warning" : statusTone[trailer.status]}>{onTrip ? `On ${onTrip.jobNumber}` : enumLabel(trailer.status)}</StatusBadge>
            <Link href="/trailers" className={btn}>Back to trailers</Link>
          </>
        }
      />
      <FlashMessage ok={ok} error={error} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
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
          {canEdit ? (
            <div className="flex flex-wrap gap-2 mt-3">
              {(["AVAILABLE", "MAINTENANCE", "RETURNED"] as const).filter((s) => s !== trailer.status).map((s) => (
                <form key={s} action={setTrailerStatus}>
                  <input type="hidden" name="id" value={trailer.id} />
                  <input type="hidden" name="status" value={s} />
                  {s === "RETURNED" ? (
                    <ConfirmButton title="Mark as returned?" message="The trailer goes back to its owner and can no longer be put on jobs." className={btn}>Mark as returned</ConfirmButton>
                  ) : (
                    <button type="submit" className={btn}>{s === "AVAILABLE" ? "Mark as available" : "Send to maintenance"}</button>
                  )}
                </form>
              ))}
            </div>
          ) : null}
        </div>

        <div className="bg-white border border-border-color rounded-md p-4">
          <h2 className="text-lg text-title mb-3">Rent</h2>
          {canPay && trailer.status !== "RETURNED" ? (
            <form action={recordRent} className="grid grid-cols-2 gap-3 items-end mb-4">
              <input type="hidden" name="trailerId" value={trailer.id} />
              <div>
                <label htmlFor="month" className={lbl}>Month</label>
                <input id="month" name="month" type="month" required max={month} defaultValue={month} className={inputClass} />
              </div>
              <div>
                <label htmlFor="amount" className={lbl}>Amount (TZS)</label>
                <input id="amount" name="amount" required inputMode="numeric" defaultValue={trailer.monthlyRent} className={inputClass} />
              </div>
              <div>
                <label htmlFor="method" className={lbl}>Paid by</label>
                <select id="method" name="method" defaultValue="BANK_TRANSFER" className={inputClass}>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="MOBILE_MONEY">Mobile money</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
              <div>
                <label htmlFor="reference" className={lbl}>Receipt or reference</label>
                <input id="reference" name="reference" className={inputClass} />
              </div>
              <div className="col-span-2">
                <button type="submit" className={btnPrimary}>Record rent payment</button>
                <span className="text-xs text-default ml-2">It also appears under Expenses as Trailer rent.</span>
              </div>
            </form>
          ) : null}
          {trailer.rentPayments.length === 0 ? (
            <p className="text-xs text-default mb-0">No rent recorded yet.</p>
          ) : (
            <table className="w-full border-collapse">
              <thead><tr><th className={th}>Month</th><th className={th}>Amount</th><th className={th}>Recorded</th>{canUndo ? <th className={th} /> : null}</tr></thead>
              <tbody>
                {trailer.rentPayments.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>{p.month}</td>
                    <td className={td}>{formatTZS(p.amount)}</td>
                    <td className={td}>{formatDate(p.paidAt)}{p.expense?.receiptRef ? ` · ${p.expense.receiptRef}` : ""}</td>
                    {canUndo ? (
                      <td className={td}>
                        <form action={undoRent}>
                          <input type="hidden" name="id" value={p.id} />
                          <ConfirmButton title="Undo this rent payment?" message="The payment and its expense are removed." className={btn}>Undo</ConfirmButton>
                        </form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="bg-white border border-border-color rounded-md p-4 mb-4">
        <h2 className="text-lg text-title mb-3">Recent jobs with this trailer</h2>
        {trailer.jobs.length === 0 ? (
          <p className="text-xs text-default mb-0">No jobs yet. Pick this trailer when you assign a truck and driver to a job.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead><tr><th className={th}>Job</th><th className={th}>Date</th><th className={th}>Route</th><th className={th}>Truck</th><th className={th}>Driver</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {trailer.jobs.map((j) => (
                  <tr key={j.id}>
                    <td className={td}><Link href={`/jobs/${j.id}`} className="text-primary">{j.jobNumber}</Link></td>
                    <td className={td}>{formatDate(j.scheduledAt)}</td>
                    <td className={td}>{j.pickup.name} → {j.dropoff.name}</td>
                    <td className={td}>{j.truck?.plateNumber ?? "—"}</td>
                    <td className={td}>{j.driver?.fullName ?? "—"}</td>
                    <td className={td}><StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {canEdit ? (
        <div>
          <h2 className="text-lg text-title mb-3">Edit trailer</h2>
          <TrailerForm
            owners={owners}
            defaults={{ id: trailer.id, plateNumber: trailer.plateNumber, ownerId: trailer.ownerId, trailerType: trailer.trailerType, capacityTons: trailer.capacityTons, monthlyRent: trailer.monthlyRent, rentFrom: trailer.rentFrom ? dayInDar(trailer.rentFrom) : "", notes: trailer.notes }}
          />
        </div>
      ) : null}
    </>
  );
}
