import Link from "next/link";
import { FlashMessage } from "@/components/ui/FlashMessage";
import { PageHeader } from "@/components/ui/PageHeader";
import { aiSecretReady } from "@/lib/ai/crypto";
import { getAiSettings, keyStatus } from "@/lib/ai/settings";
import { usageSummary } from "@/lib/ai/usage";
import { requireAccess } from "@/lib/auth/session";
import { AiSettingsForm } from "./AiSettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Assistant settings" };

export default async function AiSettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requireAccess("/settings/ai");
  if (user.role !== "OWNER") {
    const { redirect } = await import("next/navigation");
    redirect("/forbidden");
  }
  const sp = await searchParams;
  const [settings, last4, usage] = await Promise.all([getAiSettings(), keyStatus(), usageSummary()]);
  const stat = "bg-white border border-border-color rounded-md p-3";

  return (
    <>
      <PageHeader title="AI Assistant" subtitle="Choose the AI model that will advise the company, and keep its key safe. Only owners can see this page." />
      <FlashMessage ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div className={stat}><p className="text-xs text-default mb-1">Questions, last 24 hours</p><p className="text-lg font-bold text-title mb-0" data-testid="ai-usage-24h">{usage.last24h}</p></div>
        <div className={stat}><p className="text-xs text-default mb-1">Questions, last 30 days</p><p className="text-lg font-bold text-title mb-0">{usage.chats30d}</p></div>
        <div className={stat}><p className="text-xs text-default mb-1">Failed requests, 30 days</p><p className="text-lg font-bold text-title mb-0">{usage.failed30d}</p></div>
        <div className={stat}><p className="text-xs text-default mb-1">Tokens used, 30 days</p><p className="text-lg font-bold text-title mb-0">{(usage.tokensIn30d + usage.tokensOut30d).toLocaleString("en-US")}</p></div>
      </div>
      <AiSettingsForm settings={settings} last4={last4} secretReady={aiSecretReady()} />
      <p className="text-xs text-default mt-3">
        Need help? <Link href="/help/account-and-settings/ai-settings" className="text-primary underline">Read the AI Assistant settings guide</Link>.
      </p>
    </>
  );
}
