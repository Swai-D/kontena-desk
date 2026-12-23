import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/account/ProfileForm";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { roleLabels } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDate, formatTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account" };

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export default async function AccountPage() {
  const user = await requireUser();
  const account = await db.user.findUnique({
    where: { id: user.id },
    select: { name: true, email: true, role: true, isActive: true, createdAt: true, lastLoginAt: true },
  });
  if (!account) redirect("/login");

  const roleLabel = roleLabels[account.role];

  return (
    <>
      <PageHeader title="My account" subtitle="Manage your personal details and sign-in password." />

      <div className="kd-account-layout">
        <aside className="kd-account-card kd-account-profile">
          <div className="kd-account-avatar" aria-hidden="true">
            {initials(account.name)}
          </div>
          <h2 className="kd-account-name">{account.name}</h2>
          <p className="kd-account-role">{roleLabel}</p>

          <dl className="kd-account-details">
            <div className="kd-account-detail">
              <dt>
                <i className="ph-duotone ph-envelope-simple" aria-hidden="true" /> Email
              </dt>
              <dd>{account.email}</dd>
            </div>
            <div className="kd-account-detail">
              <dt>
                <i className="ph-duotone ph-shield-check" aria-hidden="true" /> Status
              </dt>
              <dd>
                <StatusBadge tone={account.isActive ? "success" : "gray"}>
                  {account.isActive ? "Active" : "Inactive"}
                </StatusBadge>
              </dd>
            </div>
            <div className="kd-account-detail">
              <dt>
                <i className="ph-duotone ph-calendar-blank" aria-hidden="true" /> Joined
              </dt>
              <dd>{formatDate(account.createdAt)}</dd>
            </div>
            <div className="kd-account-detail">
              <dt>
                <i className="ph-duotone ph-clock-counter-clockwise" aria-hidden="true" /> Last sign-in
              </dt>
              <dd>
                {account.lastLoginAt ? `${formatDate(account.lastLoginAt)} · ${formatTime(account.lastLoginAt)}` : "—"}
              </dd>
            </div>
          </dl>
        </aside>

        <div className="kd-account-main">
          <section className="kd-account-card">
            <div className="kd-account-card-head">
              <div className="flex items-center gap-3">
                <span className="kd-account-section-icon" aria-hidden="true">
                  <i className="ph-duotone ph-user-circle" />
                </span>
                <div>
                  <h2 className="kd-account-card-title">Personal information</h2>
                  <p className="kd-account-card-sub">Update your name and the email you sign in with.</p>
                </div>
              </div>
            </div>
            <ProfileForm name={account.name} email={account.email} roleLabel={roleLabel} />
          </section>

          <section className="kd-account-card">
            <div className="kd-account-card-head">
              <div className="flex items-center gap-3">
                <span className="kd-account-section-icon is-warning" aria-hidden="true">
                  <i className="ph-duotone ph-lock-key" />
                </span>
                <div>
                  <h2 className="kd-account-card-title">Change password</h2>
                  <p className="kd-account-card-sub">Choose a strong password for your account.</p>
                </div>
              </div>
            </div>
            <ChangePasswordForm />
          </section>
        </div>
      </div>
    </>
  );
}
