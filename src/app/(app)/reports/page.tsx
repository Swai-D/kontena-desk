import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { canAccess } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";

export const metadata = { title: "Reports" };

const reports = [
  { href: "/reports/daily-operations", title: "Daily operations", text: "What moved today: jobs, trucks, money in and out, and what needs attention." },
  { href: "/reports/staff-daily", title: "Staff daily", text: "Who was at work and how many trips each driver delivered." },
  { href: "/reports/sales", title: "Sales", text: "Revenue by customer, route and truck, invoiced versus collected." },
  { href: "/reports/expenses", title: "Expenses", text: "Spending by category, truck and payment method, with fuel figures." },
  { href: "/cashflow", title: "Cash flow", text: "Money received and paid out, month by month." },
  { href: "/reports/inventory", title: "Inventory", text: "Stock on hand and usage. Coming with the stock module.", soon: true },
];

export default async function ReportsIndex() {
  const user = await requireAccess("/reports");
  return (
    <>
      <PageHeader title="Reports" subtitle="Pick a report. Sales, expenses and cash flow can be downloaded as CSV." />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.filter((r) => r.soon || canAccess(user.role, r.href)).map((r) => (
          <div key={r.href} className="bg-white border border-border-color rounded-md p-4">
            <h2 className="text-lg text-title mb-1">{r.title}</h2>
            <p className="text-xs text-default">{r.text}</p>
            {r.soon ? <span className="text-xs text-default">Coming soon</span> : <Link href={r.href} className="btn-sm bg-primary border border-primary text-white inline-flex">Open</Link>}
          </div>
        ))}
      </div>
    </>
  );
}
