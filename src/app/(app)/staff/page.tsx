import { EmptyState } from "@/components/ui/EmptyState";
import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dueState } from "@/lib/fleet";
import { enumLabel, formatTZS } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Drivers & staff" };

const tone: Record<string, Tone> = { ACTIVE: "success", ON_LEAVE: "warning", TERMINATED: "gray" };
const th = "text-left py-2 px-2 font-semibold text-gray-900";
const roles = ["DRIVER", "TURNBOY", "MECHANIC", "OFFICE", "OTHER"] as const;

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; ok?: string; error?: string }> }) {
  await requireAccess("/staff");
  const { q = "", role = "", ok, error } = await searchParams;
  const people = await db.employee.findMany({
    where: {
      ...(q ? { fullName: { contains: q, mode: "insensitive" as const } } : {}),
      ...((roles as readonly string[]).includes(role) ? { role: role as (typeof roles)[number] } : {}),
    },
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
  });
  return (
    <>
      <PageHeader
        title="Drivers & staff"
        subtitle="Everyone on the payroll, with salary and per-trip pay"
        actions={<Link href="/staff/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1"><i className="icon-plus" /> Add employee</Link>}
      />
      <FlashMessage ok={ok} error={error} />
      <div className="bg-white border border-border-color rounded-md p-4">
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <input name="q" defaultValue={q} placeholder="Search by name" aria-label="Search by name" className={inputClass} style={{ maxWidth: "16rem" }} />
          <select name="role" defaultValue={role} aria-label="Role" className={inputClass} style={{ maxWidth: "10rem" }}>
            <option value="">All roles</option>
            {roles.map((r) => <option key={r} value={r}>{enumLabel(r)}</option>)}
          </select>
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Filter</button>
          {q || role ? <Link href="/staff" className="text-xs text-default">Clear</Link> : null}
        </form>
        {people.length === 0 ? (
          <EmptyState icon="users-three">{q || role ? "No one matches that filter." : "No employees yet."}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className={th}>Name</th><th className={th}>Role</th><th className={th}>Phone</th><th className={th}>Salary</th><th className={th}>Per trip</th><th className={th}>Licence</th><th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const lic = p.role === "DRIVER" ? dueState(p.licenceExpiry) : null;
                  return (
                    <tr key={p.id} className="border-b border-border-color last:border-0 align-top">
                      <td className="py-2.5 px-2 text-xs"><Link href={`/staff/${p.id}`} className="font-semibold text-primary">{p.fullName}</Link></td>
                      <td className="py-2.5 px-2 text-xs text-default">{enumLabel(p.role)}</td>
                      <td className="py-2.5 px-2 text-xs text-default">{p.phone ?? "—"}</td>
                      <td className="py-2.5 px-2 text-xs text-title">{formatTZS(p.baseSalary)}</td>
                      <td className="py-2.5 px-2 text-xs text-title">{p.perTripPay ? formatTZS(p.perTripPay) : "—"}</td>
                      <td className="py-2.5 px-2">{lic ? <StatusBadge tone={lic.tone}>{lic.tone === "danger" ? "Licence expired" : lic.tone === "warning" ? "Expiring soon" : "Valid"}</StatusBadge> : <span className="text-xs text-default">{p.role === "DRIVER" ? "Not recorded" : "—"}</span>}</td>
                      <td className="py-2.5 px-2"><StatusBadge tone={tone[p.status]}>{enumLabel(p.status)}</StatusBadge></td>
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
