import { NewJobForm } from "@/components/jobs/NewJobForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/auth/permissions";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { todayInputValue } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const metadata = { title: "New job" };

export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ truckId?: string }> }) {
  const user = await requireCapability("jobs:edit");
  const { truckId } = await searchParams;
  const [customers, locations, trucks, trailers, drivers, rates] = await Promise.all([
    db.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.truck.findMany({ where: { status: { in: ["AVAILABLE", "ON_JOB"] } }, orderBy: { plateNumber: "asc" } }),
    db.trailer.findMany({ where: { status: "AVAILABLE" }, orderBy: { plateNumber: "asc" } }),
    db.employee.findMany({ where: { role: "DRIVER", status: "ACTIVE" }, orderBy: { fullName: "asc" } }),
    db.routeRate.findMany({ where: { isActive: true } }),
  ]);
  return (
    <>
      <PageHeader title="New job" subtitle="One container, from pickup to drop-off. The price comes from the rate card." />
      <NewJobForm
        customers={customers}
        locations={locations}
        trucks={trucks.map((t) => ({ id: t.id, name: t.plateNumber }))}
        trailers={trailers.map((t) => ({ id: t.id, name: t.plateNumber }))}
        drivers={drivers.map((d) => ({ id: d.id, name: d.fullName }))}
        rates={rates.map((r) => ({ fromId: r.fromId, toId: r.toId, size: r.containerSize, customerId: r.customerId, price: r.price }))}
        defaultTruckId={trucks.some((t) => t.id === truckId) ? truckId : undefined}
        today={todayInputValue()}
        canOverridePrice={can(user.role, "jobs:price")}
      />
    </>
  );
}
