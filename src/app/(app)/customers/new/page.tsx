import { CustomerForm } from "@/components/customers/CustomerForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";

export const metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  await requireCapability("customers:edit");
  return (
    <>
      <PageHeader title="Add customer" />
      <CustomerForm />
    </>
  );
}
