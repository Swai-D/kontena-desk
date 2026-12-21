import { notFound } from "next/navigation";
import { CustomerForm } from "@/components/customers/CustomerForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireCapability("customers:edit");
  const { id } = await params;
  const customer = await db.customer.findUnique({ where: { id } });
  if (!customer) notFound();
  return (
    <>
      <PageHeader title={`Edit ${customer.name}`} />
      <CustomerForm defaults={customer} />
    </>
  );
}
