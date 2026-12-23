import Link from "next/link";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { inputClass } from "@/components/ui/FormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type Tone } from "@/components/ui/StatusBadge";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel } from "@/lib/format";
import { setCustomerActive } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };

const types = ["SHIPPING_LINE", "CONTAINER_DEPOT", "CLEARING_AGENT"] as const;
const typeTone: Record<(typeof types)[number], Tone> = {
  SHIPPING_LINE: "info",
  CONTAINER_DEPOT: "primary",
  CLEARING_AGENT: "warning",
};
const smallBtn = "btn-sm bg-white border border-border-color text-gray-900 cursor-pointer hover:bg-light";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function CustomerActions({
  customer,
  canEdit,
  compact = false,
}: {
  customer: { id: string; name: string; isActive: boolean };
  canEdit: boolean;
  compact?: boolean;
}) {
  if (!canEdit) return null;
  const btnClass = compact ? "kd-contact-action-btn" : "kd-contact-card-btn";

  return (
    <div className={compact ? "kd-contact-actions" : "kd-contact-card-actions"}>
      <Link href={`/customers/${customer.id}/edit`} className={btnClass} aria-label={`Edit ${customer.name}`}>
        <i className="ph ph-pencil-simple" aria-hidden="true" />
        {compact ? null : "Edit"}
      </Link>
      <form action={setCustomerActive}>
        <input type="hidden" name="id" value={customer.id} />
        <input type="hidden" name="active" value={customer.isActive ? "false" : "true"} />
        <ConfirmButton
          title={customer.isActive ? "Deactivate customer?" : "Re-activate customer?"}
          message={
            customer.isActive
              ? "You can re-activate them later."
              : "They will be available for new jobs and invoices again."
          }
          ask={customer.isActive}
          className={`${btnClass}${customer.isActive ? " is-danger" : ""}`}
          aria-label={customer.isActive ? `Deactivate ${customer.name}` : `Re-activate ${customer.name}`}
        >
          <i
            className={`ph ${customer.isActive ? "ph-power" : "ph-arrow-counter-clockwise"}`}
            aria-hidden="true"
          />
          {compact ? null : customer.isActive ? "Deactivate" : "Re-activate"}
        </ConfirmButton>
      </form>
    </div>
  );
}

function CustomerFilters({
  view,
  q,
  type,
  count,
  clearHref,
}: {
  view: "table" | "grid";
  q: string;
  type: string;
  count: number;
  clearHref: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
      <form className="flex flex-wrap items-center gap-2">
        {view === "grid" ? <input type="hidden" name="view" value="grid" /> : null}
        <div className="kd-contacts-search">
          <input name="q" defaultValue={q} placeholder="Search customers" aria-label="Search customers" />
          <i className="ph ph-magnifying-glass" aria-hidden="true" />
        </div>
        <select
          name="type"
          defaultValue={type}
          aria-label="Customer type"
          className={inputClass}
          style={{ maxWidth: "12rem" }}
        >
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
          <Link href={clearHref} className="text-xs text-default">
            Clear
          </Link>
        ) : null}
      </form>
      <span className="text-xs text-default">
        {count} {count === 1 ? "customer" : "customers"}
      </span>
    </div>
  );
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; ok?: string; error?: string; view?: string }>;
}) {
  const user = await requireAccess("/customers");
  const { q = "", type = "", ok, error, view: viewParam } = await searchParams;
  const canEdit = can(user.role, "customers:edit");
  const view: "table" | "grid" = viewParam === "grid" ? "grid" : "table";

  const customers = await db.customer.findMany({
    where: {
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      ...((types as readonly string[]).includes(type) ? { type: type as (typeof types)[number] } : {}),
    },
    include: { _count: { select: { jobs: true } } },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  const hrefFor = (nextView: "table" | "grid", nextQ = q, nextType = type) => {
    const params = new URLSearchParams();
    if (nextQ) params.set("q", nextQ);
    if (nextType) params.set("type", nextType);
    if (nextView === "grid") params.set("view", "grid");
    const query = params.toString();
    return query ? `/customers?${query}` : "/customers";
  };

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Shipping lines, container depots and clearing agents you move containers for"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-white border border-border-color rounded-md p-1">
              <Link
                href={hrefFor("table")}
                aria-label="Table view"
                aria-current={view === "table" ? "page" : undefined}
                className={`btn-sm inline-flex items-center gap-1 cursor-pointer ${
                  view === "table" ? "bg-dark text-white" : "bg-white text-gray-900 hover:bg-light"
                }`}
              >
                <i className="ph-duotone ph-rows" />
              </Link>
              <Link
                href={hrefFor("grid")}
                aria-label="Grid view"
                aria-current={view === "grid" ? "page" : undefined}
                className={`btn-sm inline-flex items-center gap-1 cursor-pointer ${
                  view === "grid" ? "bg-dark text-white" : "bg-white text-gray-900 hover:bg-light"
                }`}
              >
                <i className="ph-duotone ph-grid-four" />
              </Link>
            </div>
            {canEdit ? (
              <Link
                href="/customers/new"
                className="btn-sm bg-dark text-white border border-dark inline-flex items-center gap-2 hover:bg-primary-hover cursor-pointer"
              >
                <i className="ph ph-plus" /> Add customer
              </Link>
            ) : null}
          </div>
        }
      />
      <FlashMessage ok={ok} error={error} />

      {view === "table" ? (
        <div className="bg-white border border-border-color rounded-md p-4">
          <CustomerFilters
            view={view}
            q={q}
            type={type}
            count={customers.length}
            clearHref={hrefFor(view, "", "")}
          />

          {customers.length === 0 ? (
            <EmptyState icon="buildings">
              {q || type ? "No customers match that filter." : "No customers yet."}
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm kd-contacts-table">
                <thead>
                  <tr className="text-sm text-default border-b border-border-color">
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Customer</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Type</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Contact person</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Phone</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Billing</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Status</th>
                    {canEdit ? (
                      <th className="text-left py-2 px-2 font-semibold text-gray-900">Actions</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => {
                    const secondary = [c.email, c.tin ? `TIN ${c.tin}` : ""].filter(Boolean).join(" · ");
                    return (
                      <tr key={c.id} className="border-b border-border-color last:border-0">
                        <td className="py-2.5 px-2">
                          <div className="kd-contact-person">
                            <span className="kd-contact-avatar" aria-hidden="true">
                              {initials(c.name)}
                            </span>
                            <div className="min-w-0">
                              {canEdit ? (
                                <Link href={`/customers/${c.id}/edit`} className="kd-contact-link">
                                  {c.name}
                                </Link>
                              ) : (
                                <span className="kd-contact-name">{c.name}</span>
                              )}
                              {secondary ? <p className="kd-contact-sub">{secondary}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          <StatusBadge tone={typeTone[c.type]}>{enumLabel(c.type)}</StatusBadge>
                        </td>
                        <td className="py-2.5 px-2 text-sm text-default">{c.contactPerson ?? "—"}</td>
                        <td className="py-2.5 px-2 text-sm text-default whitespace-nowrap">{c.phone ?? "—"}</td>
                        <td className="py-2.5 px-2 text-sm text-default">
                          <span className="font-medium text-title">{enumLabel(c.billingCycle)}</span>
                          <br />
                          <span className="text-xs">{c.paymentTermsDays} days</span>
                        </td>
                        <td className="py-2.5 px-2">
                          <StatusBadge tone={c.isActive ? "success" : "warning"}>
                            {c.isActive ? "Active" : "Inactive"}
                          </StatusBadge>
                          <p className="text-[11px] text-default mt-1 mb-0">
                            {c._count.jobs} {c._count.jobs === 1 ? "job" : "jobs"}
                          </p>
                        </td>
                        {canEdit ? (
                          <td className="py-2.5 px-2">
                            <CustomerActions customer={c} canEdit={canEdit} compact />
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
      ) : (
        <div className="bg-white border border-border-color rounded-md p-4">
          <CustomerFilters
            view={view}
            q={q}
            type={type}
            count={customers.length}
            clearHref={hrefFor(view, "", "")}
          />

          {customers.length === 0 ? (
            <EmptyState icon="buildings">
              {q || type ? "No customers match that filter." : "No customers yet."}
            </EmptyState>
          ) : (
            <div className="kd-contact-grid">
              {customers.map((c) => (
                <article key={c.id} className="kd-contact-card">
                  <div className="kd-contact-card-head">
                    <span className="kd-contact-avatar is-large" aria-hidden="true">
                      {initials(c.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      {canEdit ? (
                        <Link href={`/customers/${c.id}/edit`} className="kd-contact-link">
                          {c.name}
                        </Link>
                      ) : (
                        <span className="kd-contact-name">{c.name}</span>
                      )}
                      <p className="kd-contact-sub">
                        {enumLabel(c.type)}
                        {c.contactPerson ? ` · ${c.contactPerson}` : ""}
                      </p>
                    </div>
                    <StatusBadge tone={c.isActive ? "success" : "warning"}>
                      {c.isActive ? "Active" : "Inactive"}
                    </StatusBadge>
                  </div>
                  <div className="kd-contact-card-body">
                    <div className="kd-contact-detail">
                      <i className="ph ph-envelope" aria-hidden="true" />
                      <span>{c.email ?? "No email"}</span>
                    </div>
                    <div className="kd-contact-detail">
                      <i className="ph ph-phone" aria-hidden="true" />
                      <span>{c.phone ?? "No phone"}</span>
                    </div>
                    <div className="kd-contact-detail">
                      <i className="ph ph-map-pin" aria-hidden="true" />
                      <span>{c.address ?? "No address"}</span>
                    </div>
                    <div className="kd-contact-detail">
                      <i className="ph ph-receipt" aria-hidden="true" />
                      <span>
                        {enumLabel(c.billingCycle)} · {c.paymentTermsDays} days · {c._count.jobs}{" "}
                        {c._count.jobs === 1 ? "job" : "jobs"}
                      </span>
                    </div>
                    {c.tin ? (
                      <div className="kd-contact-detail">
                        <i className="ph ph-identification-card" aria-hidden="true" />
                        <span>TIN {c.tin}</span>
                      </div>
                    ) : null}
                  </div>
                  <CustomerActions customer={c} canEdit={canEdit} />
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
