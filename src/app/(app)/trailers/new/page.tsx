import { TrailerForm } from "@/components/fleet/TrailerForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add trailer" };

export default async function NewTrailerPage() {
  await requireCapability("trailers:edit");
  const owners = await db.trailerOwner.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader title="Add trailer" subtitle="A trailer we rent from its owner. Jobs pair it with a truck." />
      <TrailerForm owners={owners} />
    </>
  );
}
