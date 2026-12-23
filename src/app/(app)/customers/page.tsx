import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel } from "@/lib/format";
import { setCustomerActive } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };

const types = ["SHIPPING_LINE", "CONTAINER_DEPOT", "CLEARING_AGENT"] as const;
const smallBtn =
  "btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 cursor-pointer hover:bg-primary hover:border-primary hover:text-white";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; ok?: string; error?: string }>;
}) {
  const user = await requireAccess("/customers");
  const { q = "", type = "", ok, error } = await searchParams;
  const canEdit = can(user.role, "customers:edit");

  const customers = await db.customer.findMany({
    where: {
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      ...((types as readonly string[]).includes(type) ? { type: type as (typeof types)[number] } : {}),
    },
    include: { _count: { select: { jobs: true } } },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Shipping lines, container depots and clearing agents you move containers for"
        actions={
          canEdit ? (
            <Link href="/customers/new" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1">
              <i className="icon-plus" /> Add customer
            </Link>
          ) : null
        }
      />
      <FlashMessage ok={ok} error={error} />

      <div className="bg-white border border-border-color rounded-md p-4">
        <form className="flex flex-wrap items-center gap-2 mb-3">
          <input name="q" defaultValue={q} placeholder="Search by name" aria-label="Search by name" className={inputClass} style={{ maxWidth: "16rem" }} />
          <select name="type" defaultValue={type} aria-label="Type" className={inputClass} style={{ maxWidth: "12rem" }}>
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {enumLabel(t)}
              </option>
            ))}
          </select>
          <button type="submit" className={smallBtn}>
            Filter
          </button>
          {q || type ? (
            <Link href="/customers" className="text-xs text-default">
              Clear
            </Link>
          ) : null}
        </form>

        {customers.length === 0 ? (
          <EmptyState icon="buildings">
            {q || type ? "No customers match that filter." : "No customers yet."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-default border-b border-border-color">
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Customer</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Type</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Contact</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Billing</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Jobs</th>
                  <th className="text-left py-2 px-2 font-semibold text-gray-900">Status</th>
                  {canEdit ? <th className="text-left py-2 px-2 font-semibold text-gray-900">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-b border-border-color last:border-0 align-top">
                    <td className="py-2.5 px-2 text-xs">
                      <span className="font-semibold text-title">{c.name}</span>
                      {c.tin ? (
                        <>
                          <br />
                          <span className="text-default">TIN {c.tin}</span>
                        </>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-default">{enumLabel(c.type)}</td>
                    <td className="py-2.5 px-2 text-xs text-default">
                      {c.contactPerson ?? "—"}
                      {c.phone ? (
                        <>
                          <br />
                          {c.phone}
                        </>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-default">
                      {enumLabel(c.billingCycle)}
                      <br />
                      {c.paymentTermsDays} days
                    </td>
                    <td className="py-2.5 px-2 text-xs text-default">{c._count.jobs}</td>
                    <td className="py-2.5 px-2">
                      <StatusBadge tone={c.isActive ? "success" : "gray"}>{c.isActive ? "Active" : "Inactive"}</StatusBadge>
                    </td>
                    {canEdit ? (
                      <td className="py-2.5 px-2">
                        <div className="flex flex-wrap gap-2">
                          <Link href={`/customers/${c.id}/edit`} className={smallBtn}>
                            Edit
                          </Link>
                          <form action={setCustomerActive}>
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="active" value={c.isActive ? "false" : "true"} />
                            <ConfirmButton title="Deactivate customer?" message="You can re-activate it later." ask={c.isActive} className={smallBtn}>
                              {c.isActive ? "Deactivate" : "Re-activate"}
                            </ConfirmButton>
                          </form>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
