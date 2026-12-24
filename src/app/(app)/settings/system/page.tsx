import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAccess } from "@/lib/auth/session";
import { getSystemStatus, type CheckStatus } from "@/lib/system-status";

export const dynamic = "force-dynamic";
export const metadata = { title: "System Status" };

const icon: Record<CheckStatus, { cls: string; label: string; name: string }> = {
  ok: { cls: "text-success", label: "OK", name: "check-circle" },
  warn: { cls: "text-danger", label: "Needs attention", name: "warning" },
  info: { cls: "text-default", label: "Note", name: "info" },
};

export default async function SystemStatusPage() {
  const user = await requireAccess("/settings/system");
  if (user.role !== "OWNER") redirect("/forbidden");
  const { groups, warnings, build } = await getSystemStatus(await headers());

  return (
    <>
      <PageHeader title="System Status" subtitle="Is the system ready for real work? Only owners can see this page." />
      <div className={`rounded-md border p-3 mb-4 text-sm ${warnings ? "border-danger bg-danger-transparent text-title" : "border-border-color bg-white text-title"}`} data-testid="status-summary" role="status">
        {warnings ? `${warnings} thing${warnings === 1 ? "" : "s"} need${warnings === 1 ? "s" : ""} attention.` : "Everything checked looks good."}
        {build ? <span className="text-default"> Version {build}.</span> : null}
      </div>
      <div className="grid gap-4">
        {groups.map((g) => (
          <section key={g.title} className="bg-white border border-border-color rounded-md p-4">
            <h2 className="text-base font-bold text-title mb-2">{g.title}</h2>
            <ul className="list-none p-0 m-0 divide-y divide-border-color">
              {g.checks.map((c) => (
                <li key={c.key} className="flex gap-3 py-2" data-check={c.key} data-status={c.status}>
                  <i className={`ph-duotone ph-${icon[c.status].name} ${icon[c.status].cls} text-[20px] mt-0.5`} aria-hidden />
                  <div>
                    <p className="text-sm font-semibold text-title mb-0">{c.label} <span className={`text-[11px] font-normal ${icon[c.status].cls}`}>{icon[c.status].label}</span></p>
                    <p className="text-sm text-default mb-0">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
