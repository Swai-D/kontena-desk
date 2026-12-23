import { AppShell } from "@/components/layout/AppShell";
import { roleLabels } from "@/lib/auth/permissions";
import { idleLockMs } from "@/lib/auth/idle";
import { requireUser } from "@/lib/auth/session";
import { navigationFor } from "@/lib/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
      user={{ name: user.name, email: user.email, roleLabel: roleLabels[user.role] }}
      idleTimeoutMs={idleLockMs()} navigation={navigationFor(user.role)}>
      {children}
    </AppShell>
  );
}
