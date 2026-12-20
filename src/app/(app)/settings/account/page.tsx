import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { roleLabels } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title="My account" subtitle={`${user.name} · ${user.email} · ${roleLabels[user.role]}`} />
      <div className="bg-white border border-border-color rounded-md p-4">
        <h2 className="text-lg text-title mb-3">Change password</h2>
        <ChangePasswordForm />
      </div>
    </>
  );
}
