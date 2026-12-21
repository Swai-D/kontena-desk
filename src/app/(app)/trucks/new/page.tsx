import { TruckForm } from "@/components/fleet/TruckForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";

export const metadata = { title: "Add truck" };

export default async function NewTruckPage() {
  await requireCapability("trucks:edit");
  return (
    <>
      <PageHeader title="Add truck" />
      <TruckForm />
    </>
  );
}
