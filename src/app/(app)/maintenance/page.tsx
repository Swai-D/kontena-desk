import { AddDocumentForm, AddServiceForm, DocumentTable, ServiceTable } from "@/components/fleet/FleetForms";
import { AddPanel } from "@/components/ui/AddPanel";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { DUE_SOON_DAYS, latestDocuments } from "@/lib/fleet";
import { addDays } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Maintenance" };
const card = "bg-white border border-border-color rounded-md p-4";

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/maintenance");
  const { ok, error } = await searchParams;
  const canEdit = can(user.role, "maintenance:edit");
  const horizon = addDays(new Date(), DUE_SOON_DAYS);

  const [trucks, services, docs, history] = await Promise.all([
    db.truck.findMany({ where: { status: { not: "INACTIVE" } }, orderBy: { plateNumber: "asc" }, select: { id: true, plateNumber: true } }),
    db.serviceRecord.findMany({ where: { doneAt: null }, include: { truck: true }, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }] }),
    db.truckDocument.findMany({ where: { truck: { status: { not: "INACTIVE" } } }, include: { truck: true }, orderBy: { expiresAt: "asc" } }),
    db.serviceRecord.findMany({ where: { doneAt: { not: null } }, include: { truck: true }, orderBy: { doneAt: "desc" }, take: 10 }),
  ]);

  return (
    <>
      <PageHeader title="Maintenance" subtitle="Services to schedule, paperwork about to expire, and what was done recently" />
      <FlashMessage ok={ok} error={error} />
      <div className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Scheduled services</h2>
          <ServiceTable rows={services} canEdit={canEdit} returnTo="/maintenance" showTruck />
          {canEdit ? (
            <div className="mt-3">
              <AddPanel title="Schedule a service" hint="By date or odometer">
                <AddServiceForm trucks={trucks} returnTo="/maintenance" />
              </AddPanel>
            </div>
          ) : null}
        </div>
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Documents expired or expiring in {DUE_SOON_DAYS} days</h2>
          <DocumentTable rows={latestDocuments(docs).filter((d) => d.expiresAt <= horizon)} canEdit={canEdit} returnTo="/maintenance" showTruck />
          {canEdit ? (
            <div className="mt-3">
              <AddPanel title="Add a document" hint="Insurance, road licence, inspection and more">
                <AddDocumentForm trucks={trucks} returnTo="/maintenance" />
              </AddPanel>
            </div>
          ) : null}
        </div>
        <div className={card}>
          <h2 className="text-lg text-title mb-3">Recently completed</h2>
          <ServiceTable rows={history} canEdit={false} returnTo="/maintenance" showTruck />
        </div>
      </div>
    </>
  );
}
