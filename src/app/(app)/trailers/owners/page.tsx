import Link from "next/link";
import { OwnerForm } from "@/components/fleet/OwnerForm";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatTZS } from "@/lib/format";
import { setOwnerActive } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trailer owners" };

const btn = "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";
const th = "text-left text-xs font-semibold text-default px-3 py-2 border-b border-border-color whitespace-nowrap";
const td = "px-3 py-2 text-sm border-b border-border-color";

export default async function OwnersPage({ searchParams }: { searchParams: Promise<{ edit?: string; ok?: string; error?: string }> }) {
  const user = await requireAccess("/trailers");
  const { edit, ok, error } = await searchParams;
  const canEdit = can(user.role, "trailers:edit");
  const owners = await db.trailerOwner.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { trailers: { select: { plateNumber: true, monthlyRent: true, status: true } } },
  });
  const editing = canEdit && edit ? owners.find((o) => o.id === edit) : undefined;

  return (
    <>
      <PageHeader title="Trailer owners" subtitle="The people and companies we rent trailers from." actions={<Link href="/trailers" className={btn}>Back to trailers</Link>} />
      <FlashMessage ok={ok} error={error} />
      {canEdit ? <OwnerForm defaults={editing ?? {}} /> : null}
      {owners.length === 0 ? (
        <EmptyState icon="user-circle">No owners yet. Add the first one above.</EmptyState>
      ) : (
        <div className="bg-white border border-border-color rounded-md overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Owner</th><th className={th}>Phone</th><th className={th}>Trailers with us</th><th className={th}>Rent a month</th><th className={th}>Status</th>
                {canEdit ? <th className={th}>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {owners.map((o) => {
                const kept = o.trailers.filter((t) => t.status !== "RETURNED");
                return (
                  <tr key={o.id}>
                    <td className={td}>{o.name}</td>
                    <td className={td}>{[o.phone, o.altPhone].filter(Boolean).join(" / ") || "—"}</td>
                    <td className={td}>{kept.length ? kept.map((t) => t.plateNumber).join(", ") : "—"}</td>
                    <td className={td}>{formatTZS(kept.reduce((sum, t) => sum + t.monthlyRent, 0))}</td>
                    <td className={td}><StatusBadge tone={o.isActive ? "success" : "gray"}>{o.isActive ? "Active" : "Inactive"}</StatusBadge></td>
                    {canEdit ? (
                      <td className={td}>
                        <div className="flex gap-2">
                          <Link href={`/trailers/owners?edit=${o.id}`} className={btn}>Edit</Link>
                          <form action={setOwnerActive}>
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="active" value={o.isActive ? "0" : "1"} />
                            {o.isActive ? (
                              <ConfirmButton title="Deactivate this owner?" message="They stay in the history but cannot be picked for new trailers." className={btn}>Deactivate</ConfirmButton>
                            ) : (
                              <button type="submit" className={btn}>Reactivate</button>
                            )}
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
    </>
  );
}
