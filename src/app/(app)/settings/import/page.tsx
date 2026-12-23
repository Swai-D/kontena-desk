import Link from "next/link";
import { ImportForm } from "@/components/import/ImportForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  IMPORT_DEFINITIONS,
  IMPORT_TYPES,
  isImportType,
  type ImportType,
} from "@/lib/import-catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import data" };

const card = "bg-white border border-border-color rounded-md p-4";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireCapability("import:edit");
  const sp = await searchParams;
  const type: ImportType = sp.type && isImportType(sp.type) ? sp.type : "customers";

  const [customers, locations, rates, trucks, staff, inventory] = await Promise.all([
    db.customer.count(),
    db.location.count(),
    db.routeRate.count(),
    db.truck.count(),
    db.employee.count(),
    db.inventoryItem.count(),
  ]);
  const counts: Record<ImportType, number> = {
    customers,
    locations,
    rates,
    trucks,
    staff,
    inventory,
  };
  const def = IMPORT_DEFINITIONS.find((item) => item.type === type)!;

  return (
    <>
      <PageHeader
        title="Import data"
        subtitle="Bring in customers, locations, rates, trucks, staff and inventory from a CSV file"
      />

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 mb-3">
        {IMPORT_TYPES.map((itemType) => {
          const item = IMPORT_DEFINITIONS.find((d) => d.type === itemType)!;
          const active = itemType === type;
          return (
            <Link
              key={itemType}
              href={`/settings/import?type=${itemType}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-md border p-3 no-underline ${
                active
                  ? "border-primary bg-primary-transparent text-primary"
                  : "border-border-color bg-white text-title hover:bg-light"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <i className={`ph-duotone ph-${item.icon}`} aria-hidden="true" />
                {item.label}
              </span>
              <span className={`block text-[11px] mt-1 ${active ? "text-primary" : "text-default"}`}>
                {counts[itemType]} existing
              </span>
            </Link>
          );
        })}
      </div>

      <div className={`${card} mb-3`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg text-title mb-1">{def.label}</h2>
            <p className="text-xs text-default mb-0">{def.description}</p>
          </div>
          <Link href={def.listHref} className="text-xs text-primary">
            View existing {def.label.toLowerCase()}
          </Link>
        </div>
      </div>

      <div className={`${card} mb-3`}>
        <h2 className="text-base text-title mb-2">Columns</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-default border-b border-border-color">
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Column</th>
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Required</th>
                <th className="text-left py-2 px-2 font-semibold text-gray-900">Notes</th>
              </tr>
            </thead>
            <tbody>
              {def.columns.map((col) => (
                <tr key={col.key} className="border-b border-border-color last:border-0 align-top">
                  <td className="py-2 px-2 text-xs font-semibold text-title whitespace-nowrap">{col.label}</td>
                  <td className="py-2 px-2 text-xs text-default whitespace-nowrap">{col.required ? "Yes" : "Optional"}</td>
                  <td className="py-2 px-2 text-xs text-default">{col.hint}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ImportForm key={type} type={type} />
    </>
  );
}
