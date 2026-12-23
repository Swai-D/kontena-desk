import Link from "next/link";
import type { DashboardData } from "@/lib/queries/dashboard";
import { containerSizeLabel, daysUntil, enumLabel, formatDate, formatTZS } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge, jobStatusTone } from "@/components/ui/StatusBadge";
import { alertIcon } from "@/components/layout/alert-icons";
import { DonutChart } from "./DonutChart";
import { RevenueChart } from "./RevenueChart";
import type { Checklist } from "@/lib/onboarding";
import { OnboardingCard, OnboardingShow } from "./OnboardingCard";

export function DashboardView({ data, greeting, checklist }: { data: DashboardData; greeting: string; checklist: Checklist }) {
  const profit = data.month.revenue - data.month.expenses - data.month.payroll;
  const utilisation = data.fleet.total ? Math.round((data.fleet.onJob / data.fleet.total) * 100) : 0;

  return (
    <>
      <PageHeader
        title={greeting}
        subtitle={
          data.alerts.length
            ? `${data.alerts.length} ${data.alerts.length === 1 ? "item needs" : "items need"} your attention today.`
            : "Nothing urgent today."
        }
        actions={
          <Link
            href="/reports/daily-operations"
            className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-2 hover:bg-primary hover:border-primary hover:text-white"
          >
            <i className="icon-file-text" /> Daily report
          </Link>
        }
      />

      {checklist.hidden ? <OnboardingShow /> : <OnboardingCard checklist={checklist} />}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-3">
        <StatCard
          label="Jobs today"
          value={String(data.today.total)}
          icon="package"
          tone="primary"
          footer={
            <>
              <span>{data.today.pending} waiting</span>
              <span>·</span>
              <span>{data.today.inTransit} on the road</span>
              <span>·</span>
              <span>{data.today.delivered} done</span>
            </>
          }
        />
        <StatCard
          label="Trucks on the road"
          value={`${data.fleet.onJob} / ${data.fleet.total}`}
          icon="truck"
          tone="info"
          footer={
            <>
              <span>{data.fleet.available} available</span>
              <span>·</span>
              <span>{data.fleet.maintenance} in workshop</span>
              <span>·</span>
              <span>{utilisation}% utilised</span>
            </>
          }
        />
        <StatCard
          label="Revenue this month"
          value={formatTZS(data.month.revenue)}
          icon="money"
          tone="success"
          footer={<span>{data.month.jobsDelivered} jobs delivered</span>}
        />
        <StatCard
          label="Expenses this month"
          value={formatTZS(data.month.expenses + data.month.payroll)}
          icon="gas-pump"
          tone="orange"
          footer={
            <>
              <span>Fuel {formatTZS(data.fuelThisMonth)}</span>
              <span>·</span>
              <span className={profit >= 0 ? "text-success" : "text-danger"}>
                {profit >= 0 ? "Profit" : "Loss"} {formatTZS(Math.abs(profit))}
              </span>
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 mb-3">
        <div className="bg-white border border-border-color rounded-md p-4 xl:col-span-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg max-lg:text-[17px] text-title mb-0">Revenue vs Expenses</h2>
            <span className="text-xs text-default">Last 6 months</span>
          </div>
          <RevenueChart {...data.chart} />
          <div className="flex items-center justify-center gap-4 mt-2 text-[11px]">
            <div className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-success" />
              <span className="text-default">Revenue (delivered jobs)</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-orange" />
              <span className="text-default">Expenses</span>
            </div>
          </div>
        </div>

        <div className="xl:col-span-4 flex flex-col gap-3">
        <div className="bg-white border border-border-color rounded-md p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg max-lg:text-[17px] text-title mb-0">Needs attention</h2>
            <StatusBadge tone={data.alerts.length ? "warning" : "success"}>{data.alerts.length}</StatusBadge>
          </div>
          {data.alerts.length === 0 ? (
            <p className="text-xs text-default mb-0">
              Nothing urgent. You&apos;re all caught up.
            </p>
          ) : (
            <div className="space-y-3 max-h-[300px] overflow-y-auto">
              {data.alerts.map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div
                    className={`size-9 rounded-md flex items-center justify-center shrink-0 ${
                      a.severity === "danger" ? "bg-danger-transparent" : "bg-warning-transparent"
                    }`}
                  >
                    <i
                      className={`ph-duotone ph-${alertIcon[a.kind]} ${
                        a.severity === "danger" ? "text-danger" : "text-warning"
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-title truncate mb-0">{a.title}</p>
                    <p className="text-[11px] text-default mb-0">
                      {a.detail}
                      {a.date ? ` · ${formatDate(a.date)}` : ""}
                      {a.date && daysUntil(a.date) >= 0 ? ` (${daysUntil(a.date)}d)` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-border-color rounded-md p-4">
          <h2 className="text-lg max-lg:text-[17px] text-title mb-4">Money owed to you</h2>
          <div className="space-y-4">
            <div>
              <p className="text-xs text-default mb-1">Outstanding invoices</p>
              <h3 className="text-xl font-bold text-gray-900 mb-0">{formatTZS(data.receivables.outstanding)}</h3>
              <p className="text-[11px] text-default mb-0">{data.receivables.openInvoices} open invoices</p>
            </div>
            <div className="pt-3 border-t border-border-color">
              <p className="text-xs text-default mb-1">Overdue</p>
              <h3 className={`text-xl font-bold mb-0 ${data.receivables.overdue > 0 ? "text-danger" : "text-gray-900"}`}>
                {formatTZS(data.receivables.overdue)}
              </h3>
            </div>
          </div>
        </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 mb-3">
        <div className="bg-white border border-border-color rounded-md p-4 lg:col-span-8" data-testid="fleet-board">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg max-lg:text-[17px] text-title mb-0">Fleet status</h2>
            <Link
              href="/trucks"
              className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-primary hover:text-white hover:border-primary"
            >
              Trucks <i className="icon-chevron-right" />
            </Link>
          </div>
          <div className="mb-4">
            <DonutChart
              totalLabel="Trucks"
              slices={[
                { label: "On a job", value: data.fleet.onJob, tone: "primary" },
                { label: "Available", value: data.fleet.available, tone: "success" },
                { label: "In workshop", value: data.fleet.maintenance, tone: "danger" },
                { label: "Other", value: Math.max(0, data.fleet.total - data.fleet.onJob - data.fleet.available - data.fleet.maintenance), tone: "warning" },
              ]}
            />
          </div>
          {data.fleetBoard.length === 0 ? (
            <p className="text-xs text-default mb-0">No trucks yet. Add one under Trucks.</p>
          ) : (
            <div className="space-y-3">
              {data.fleetBoard.map((t) => (
                <div key={t.id} className="flex items-center gap-3 pb-3 border-b border-border-color last:border-0">
                  <div className="size-9 rounded-md bg-primary-transparent flex items-center justify-center shrink-0">
                    <i className="ph-duotone ph-truck text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-title mb-0">
                      {t.plateNumber}
                      {t.label ? <span className="text-default font-normal"> · {t.label}</span> : null}
                    </p>
                    <p className="text-[11px] text-default mb-0 truncate">
                      {t.job
                        ? `${t.job.jobNumber} · ${t.job.route}${t.job.driver ? ` · ${t.job.driver}` : ""}`
                        : t.status === "MAINTENANCE"
                          ? "In the workshop"
                          : "No job right now"}
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      t.job
                        ? jobStatusTone[t.job.status]
                        : t.status === "MAINTENANCE"
                          ? "danger"
                          : "success"
                    }
                  >
                    {t.job?.status === "IN_TRANSIT" ? "On the road" : t.job ? "Assigned" : enumLabel(t.status)}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-default mt-3 mb-0">
            Shows each truck&apos;s current job. Live GPS position is not connected yet.
          </p>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-4">
          <div className="bg-white border border-border-color rounded-md p-4" data-testid="attendance-widget">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg max-lg:text-[17px] text-title mb-0">Drivers today</h2>
              <Link href="/attendance" className="text-xs text-primary">
                Attendance
              </Link>
            </div>
            <DonutChart
              totalLabel="Drivers"
              slices={[
                { label: "Present", value: data.attendance.present, tone: "success" },
                { label: "Absent", value: data.attendance.absent, tone: "danger" },
                { label: "Leave / off", value: data.attendance.leave, tone: "info" },
                { label: "Not marked", value: data.attendance.notMarked, tone: "warning" },
              ]}
            />
          </div>

          <div className="bg-white border border-border-color rounded-md p-4" data-testid="top-customers">
            <h2 className="text-lg max-lg:text-[17px] text-title mb-3">Top customers this month</h2>
            {data.topCustomers.length === 0 ? (
              <p className="text-xs text-default mb-0">No delivered jobs this month yet.</p>
            ) : (
              <div className="space-y-2">
                {data.topCustomers.map((c) => (
                  <div key={c.name} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-title truncate mb-0">{c.name}</p>
                      <p className="text-[11px] text-default mb-0">{c.jobs} jobs</p>
                    </div>
                    <span className="text-xs text-gray-900 shrink-0">{formatTZS(c.revenue)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-border-color rounded-md p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg max-lg:text-[17px] text-title mb-0">Recent jobs</h2>
            <Link
              href="/jobs"
              className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1 hover:bg-primary hover:text-white hover:border-primary"
            >
              View All <i className="icon-chevron-right" />
            </Link>
          </div>
          {data.recentJobs.length === 0 ? (
            <p className="text-xs text-default mb-0">No jobs yet. Create the first one with “New Job”.</p>
          ) : (
            <>
            <ul className="md:hidden mb-0">
              {data.recentJobs.map((j) => (
                <li key={j.id} className="py-3 border-b border-border-color last:border-0">
                  <Link href={`/jobs/${j.id}`} className="block">
                    <span className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-primary">{j.jobNumber}</span>
                      <StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge>
                    </span>
                    <span className="block text-xs font-semibold text-title">{j.customer}</span>
                    <span className="block text-[11px] text-default">{j.pickup} → {j.dropoff}</span>
                    <span className="flex justify-between gap-2 text-[11px] text-default mt-1">
                      <span>{containerSizeLabel(j.containerSize)} · {formatDate(j.scheduledAt)}</span>
                      <span className="font-semibold text-gray-900">{formatTZS(j.price)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-default border-b border-border-color">
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Job</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Customer</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Route</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Truck / Driver</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Amount</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-900">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentJobs.map((j) => (
                    <tr key={j.id} className="border-b border-border-color last:border-0">
                      <td className="py-2.5 px-2 text-xs text-default">
                        <span className="text-primary font-medium">{j.jobNumber}</span>
                        <br />
                        {containerSizeLabel(j.containerSize)} · {formatDate(j.scheduledAt)}
                      </td>
                      <td className="py-2.5 px-2 text-xs font-semibold text-title">{j.customer}</td>
                      <td className="py-2.5 px-2 text-xs text-default">
                        {j.pickup} <i className="ph ph-arrow-right text-[10px]" /> {j.dropoff}
                      </td>
                      <td className="py-2.5 px-2 text-xs text-default">
                        {j.truck ?? "Unassigned"}
                        {j.driver ? (
                          <>
                            <br />
                            {j.driver}
                          </>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-2 text-xs text-gray-900">{formatTZS(j.price)}</td>
                      <td className="py-2.5 px-2">
                        <StatusBadge tone={jobStatusTone[j.status]}>{enumLabel(j.status)}</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
    </>
  );
}
