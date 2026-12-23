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
import { enumLabel } from "@/lib/format";
import { formatCoordinates, point } from "@/lib/geo";
import { addLocation, setLocationActive, updateLocation } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Locations" };

const types = ["PORT", "DEPOT", "ICD", "CFS", "YARD", "OTHER"] as const;
const small = `${inputClass} py-1 text-xs`;
const smallBtn =
  "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";

export default async function LocationsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/locations");
  const { ok, error } = await searchParams;
  const canEdit = can(user.role, "locations:edit");

  const locations = await db.location.findMany({
    include: { _count: { select: { jobsFrom: true, jobsTo: true } } },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return (
    <>
      <PageHeader title="Locations" subtitle="Ports, depots, ICDs and yards you pick up from and deliver to" />
      <FlashMessage ok={ok} error={error} />

      {canEdit ? (
        <AddPanel title="Add a location" hint="Port, depot, ICD or yard">
          <div>
          <form action={addLocation} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <input name="name" required placeholder="Name, e.g. Kurasini Depot" aria-label="Name" className={inputClass} />
            <input name="area" placeholder="Area, e.g. Temeke" aria-label="Area" className={inputClass} />
            <select name="type" defaultValue="DEPOT" aria-label="Type" className={inputClass}>
              {types.map((t) => (
                <option key={t} value={t}>
                  {enumLabel(t)}
                </option>
              ))}
            </select>
            <input name="coordinates" placeholder="-6.8327, 39.2925" aria-label="Coordinates" className={inputClass} />
            <button type="submit" className="btn-sm bg-primary border border-primary text-white cursor-pointer py-2">
              Add location
            </button>
          </form>
          <p className="truck-hint mt-2">Coordinates put the place on the map: in Google Maps, right-click the spot and click the numbers to copy them.</p>
          </div>
        </AddPanel>
      ) : null}

      <div className="bg-white border border-border-color rounded-md p-4">
        {locations.length === 0 ? (
          <EmptyState icon="map-pin">No locations yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Name</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Area</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Type</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Coordinates</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Jobs</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Status</th>
                  {canEdit ? <th className="text-left py-2 px-2 font-semibold text-gray-900">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {locations.map((l) => {
                  const formId = `loc-${l.id}`;
                  return (
                    <tr key={l.id} className="border-b border-border-color last:border-0 align-top">
                      {canEdit ? (
                        <>
                          <td className="py-2 px-2">
                            <input form={formId} name="name" required defaultValue={l.name} aria-label={`Name of ${l.name}`} className={small} />
                          </td>
                          <td className="py-2 px-2">
                            <input form={formId} name="area" defaultValue={l.area ?? ""} aria-label={`Area of ${l.name}`} className={small} />
                          </td>
                          <td className="py-2 px-2">
                            <select form={formId} name="type" defaultValue={l.type} aria-label={`Type of ${l.name}`} className={small}>
                              {types.map((t) => (
                                <option key={t} value={t}>
                                  {enumLabel(t)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2">
                            <input form={formId} name="coordinates" defaultValue={formatCoordinates(point(l))} placeholder="Not set" aria-label={`Coordinates of ${l.name}`} className={small} style={{ minWidth: "11rem" }} />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-2 text-xs font-semibold text-title">{l.name}</td>
                          <td className="py-2.5 px-2 text-xs text-default">{l.area ?? "—"}</td>
                          <td className="py-2.5 px-2 text-xs text-default">{enumLabel(l.type)}</td>
                          <td className="py-2.5 px-2 text-xs text-default">{formatCoordinates(point(l)) || "—"}</td>
                        </>
                      )}
                      <td className="py-2.5 px-2 text-xs text-default">{l._count.jobsFrom + l._count.jobsTo}</td>
                      <td className="py-2.5 px-2">
                        <StatusBadge tone={l.isActive ? "success" : "gray"}>{l.isActive ? "Active" : "Inactive"}</StatusBadge>
                      </td>
                      {canEdit ? (
                        <td className="py-2 px-2">
                          <div className="flex flex-wrap gap-2">
                            <form id={formId} action={updateLocation}>
                              <input type="hidden" name="id" value={l.id} />
                              <button type="submit" className={smallBtn}>
                                Save
                              </button>
                            </form>
                            <form action={setLocationActive}>
                              <input type="hidden" name="id" value={l.id} />
                              <input type="hidden" name="active" value={l.isActive ? "false" : "true"} />
                              <ConfirmButton title="Deactivate location?" message="You can re-activate it later." ask={l.isActive} className={smallBtn}>
                                {l.isActive ? "Deactivate" : "Re-activate"}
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
