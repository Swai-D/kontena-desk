import { ItemForm } from "@/components/fleet/ItemForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";

export const metadata = { title: "Add stock item" };

export default async function NewItemPage() {
  await requireCapability("inventory:edit");
  return (
    <>
      <PageHeader title="Add stock item" />
      <ItemForm />
    </>
  );
}
