import { redirect } from "next/navigation";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireUser } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/queries/dashboard";
import { getChecklist } from "@/lib/onboarding";

// Always read live numbers from the database.
export const dynamic = "force-dynamic";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === "DRIVER") redirect("/driver");
  let data;
  let checklist;
  try {
    [data, checklist] = await Promise.all([getDashboardData(user.role), getChecklist(user)]);
  } catch (error) {
    console.error("Dashboard query failed:", error);
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="bg-white border border-border-color rounded-md p-6">
          <h2 className="text-lg text-title mb-1">Can&apos;t reach the database</h2>
          <p className="text-xs text-default mb-2">
            Check that PostgreSQL is running and that <code>DATABASE_URL</code> in <code>.env</code> is correct, then
            run <code>npm run db:migrate</code>.
          </p>
        </div>
      </>
    );
  }
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Dar_es_Salaam" }).format(new Date()));
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  return <DashboardView data={data} checklist={checklist} greeting={`Good ${part}, ${user.name.split(" ")[0]} 👋`} />;
}
