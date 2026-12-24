import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { canAccess } from "@/lib/auth/permissions";
import { requireAccess } from "@/lib/auth/session";

export const metadata = { title: "Reports" };

const reports = [
  { href: "/reports/daily-operations", title: "Daily operations", icon: "calendar-check", text: "What moved today: jobs, trucks, money in and out, and what needs attention." },
  { href: "/reports/staff-daily", title: "Staff daily", icon: "users-three", text: "Who was at work and how many trips each driver delivered." },
  { href: "/reports/sales", title: "Sales", icon: "chart-line-up", text: "Revenue by customer, route and truck, invoiced versus collected." },
  { href: "/reports/profit", title: "Profit", icon: "trend-up", text: "What each truck earned after trip pay, fuel and its other costs." },
  { href: "/reports/expenses", title: "Expenses", icon: "gas-pump", text: "Spending by category, truck and payment method, with fuel figures." },
  { href: "/cashflow", title: "Cash flow", icon: "money", text: "Money received and paid out, month by month." },
  { href: "/reports/inventory", title: "Inventory", icon: "cube", text: "Stock on hand, value, what came in and went out." },
];

export default async function ReportsIndex() {
  const user = await requireAccess("/reports");
  return (
    <>
      <PageHeader title="Reports" subtitle="Pick a report. Sales, expenses and cash flow can be downloaded as CSV." />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.filter((r) => canAccess(user.role, r.href)).map((r) => (
          <Link key={r.href} href={r.href} className="bg-white border border-border-color rounded-md p-4 kd-report">
            <span className="kd-metric-icon bg-primary-transparent text-primary"><i className={`ph-duotone ph-${r.icon}`} /></span>
            <span>
              <span className="block text-base font-semibold text-title mb-1">{r.title}</span>
              <span className="block text-xs text-default">{r.text}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
