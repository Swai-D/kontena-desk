import { StaffForm } from "@/components/fleet/StaffForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";

export const metadata = { title: "Add employee" };

export default async function NewStaffPage() {
  await requireCapability("staff:edit");
  return (
    <>
      <PageHeader title="Add employee" />
      <StaffForm />
    </>
  );
}
