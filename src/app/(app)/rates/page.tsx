import { AddPanel } from "@/components/ui/AddPanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { containerSizeLabel, formatTZS } from "@/lib/format";
import { findRate } from "@/lib/rates";
import { addRates, setRateActive, updateRatePrice } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Route rates" };

const smallBtn =
  "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";

type Search = { ok?: string; error?: string; from?: string; to?: string; size?: string; customer?: string };

export default async function RatesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireAccess("/rates");
  const sp = await searchParams;
  const canEdit = can(user.role, "rates:edit");

  const [rates, locations, customers] = await Promise.all([
    db.routeRate.findMany({ include: { from: true, to: true, customer: true } }),
    db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  // Group by route; standard rates before customer-specific ones; 20ft before 40ft.
  rates.sort(
    (a, b) =>
      a.from.name.localeCompare(b.from.name) ||
      a.to.name.localeCompare(b.to.name) ||
      Number(a.customerId !== null) - Number(b.customerId !== null) ||
      (a.customer?.name ?? "").localeCompare(b.customer?.name ?? "") ||
      a.containerSize.localeCompare(b.containerSize),
  );

  const size = sp.size === "FT20" || sp.size === "FT40" ? sp.size : null;
  const checked =
    sp.from && sp.to && size ? await findRate({ fromId: sp.from, toId: sp.to, containerSize: size, customerId: sp.customer || null }) : null;
  const wantsCheck = Boolean(sp.from && sp.to && size);

  return (
    <>
      <PageHeader title="Route rates" subtitle="The fixed price for moving one empty container from A to B" />
      <FlashMessage ok={sp.ok} error={sp.error} />

      <div className="bg-white border border-border-color rounded-md p-4 mb-3">
        <h2 className="text-lg text-title mb-3">Price check</h2>
        <form className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
          <select name="from" defaultValue={sp.from ?? ""} aria-label="From" className={inputClass}>
            <option value="">From…</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <select name="to" defaultValue={sp.to ?? ""} aria-label="To" className={inputClass}>
            <option value="">To…</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <select name="size" defaultValue={size ?? "FT20"} aria-label="Container size" className={inputClass}>
            <option value="FT20">20ft</option>
            <option value="FT40">40ft</option>
          </select>
          <select name="customer" defaultValue={sp.customer ?? ""} aria-label="Customer" className={inputClass}>
            <option value="">Any customer (standard rate)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit" className={`${smallBtn} justify-center py-2`}>
            Check price
          </button>
        </form>
        {wantsCheck ? (
          <p role="status" className="text-sm mt-3 mb-0">
            {checked ? (
              <>
                <b className="text-title">{formatTZS(checked.price)}</b>{" "}
                <span className="text-default">({checked.source === "customer" ? "rate agreed with this customer" : "standard rate"})</span>
              </>
            ) : (
              <span className="text-warning">No active rate for that route and size yet.</span>
            )}
          </p>
        ) : null}
      </div>

      {canEdit ? (
        <AddPanel title="Add rates" hint="Set the 20ft and 40ft price for a route">
          <div>
          <form action={addRates} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
            <select name="fromId" required defaultValue="" aria-label="From" className={inputClass}>
              <option value="" disabled>
                From…
              </option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select name="toId" required defaultValue="" aria-label="To" className={inputClass}>
              <option value="" disabled>
                To…
              </option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select name="customerId" defaultValue="" aria-label="Customer" className={inputClass}>
              <option value="">Standard (all customers)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  Only {c.name}
                </option>
              ))}
            </select>
            <input name="price20" inputMode="numeric" placeholder="20ft price (TZS)" aria-label="20ft price" className={inputClass} />
            <input name="price40" inputMode="numeric" placeholder="40ft price (TZS)" aria-label="40ft price" className={inputClass} />
            <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer py-2">
              Add rates
            </button>
          </form>
          <p className="text-[11px] text-default mt-2 mb-0">
            A customer-specific rate overrides the standard rate for that customer only. Leave a price blank to skip that size.
          </p>
          </div>
        </AddPanel>
      ) : null}

      <div className="bg-white border border-border-color rounded-md p-4">
        {rates.length === 0 ? (
          <EmptyState icon="path">No rates yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Route</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Size</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Applies to</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Price</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Status</th>
                  {canEdit ? <th className="text-left py-2 px-2 font-semibold text-gray-900">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => {
                  const formId = `rate-${r.id}`;
                  return (
                    <tr key={r.id} className="border-b border-border-color last:border-0 align-top" style={{ opacity: r.isActive ? 1 : 0.6 }}>
                      <td className="py-2.5 px-2 text-xs font-semibold text-title">
                        {r.from.name} <i className="ph ph-arrow-right text-[10px]" /> {r.to.name}
                      </td>
                      <td className="py-2.5 px-2 text-xs text-default">{containerSizeLabel(r.containerSize)}</td>
                      <td className="py-2.5 px-2 text-xs text-default">{r.customer ? r.customer.name : "Standard"}</td>
                      <td className="py-2 px-2 text-xs">
                        {canEdit ? (
                          <input
                            form={formId}
                            name="price"
                            inputMode="numeric"
                            defaultValue={r.price}
                            aria-label={`Price for ${r.from.name} to ${r.to.name} ${containerSizeLabel(r.containerSize)}`}
                            className={`${inputClass} py-1 text-xs`}
                            style={{ maxWidth: "8rem" }}
                          />
                        ) : (
                          formatTZS(r.price)
                        )}
                      </td>
                      <td className="py-2.5 px-2">
                        <StatusBadge tone={r.isActive ? "success" : "gray"}>{r.isActive ? "Active" : "Inactive"}</StatusBadge>
                      </td>
                      {canEdit ? (
                        <td className="py-2 px-2">
                          <div className="flex flex-wrap gap-2">
                            <form id={formId} action={updateRatePrice}>
                              <input type="hidden" name="id" value={r.id} />
                              <button type="submit" className={smallBtn}>
                                Save price
                              </button>
                            </form>
                            <form action={setRateActive}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="active" value={r.isActive ? "false" : "true"} />
                              <ConfirmButton title="Deactivate rate?" message="You can re-activate it later." ask={r.isActive} className={smallBtn}>
                                {r.isActive ? "Deactivate" : "Re-activate"}
                              </ConfirmButton>
                            </form>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
