import { DashboardView } from "@/components/dashboard/DashboardView";
import { PageHeader } from "@/components/ui/PageHeader";
import { getDashboardData } from "@/lib/queries/dashboard";

// Always read live numbers from the database.
export const dynamic = "force-dynamic";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  let data;
  try {
    data = await getDashboardData();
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
  return <DashboardView data={data} />;
}
