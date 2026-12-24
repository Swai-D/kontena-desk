// Client-safe: no file access here, so the top bar can use it.
/** The ? icon in the top bar opens the guide for the page you are on. First match wins. */
export const PAGE_GUIDES: [RegExp, string][] = [
  [/^\/$/, "getting-started/dashboard"],
  [/^\/jobs\/new$/, "jobs/create-a-job"],
  [/^\/jobs\/[^/]+$/, "jobs/the-job-page"],
  [/^\/jobs$/, "jobs/jobs-list"],
  [/^\/driver/, "jobs/my-jobs-for-drivers"],
  [/^\/tracking/, "jobs/live-tracking"],
  [/^\/customers/, "customers-and-prices/customers"],
  [/^\/locations/, "customers-and-prices/locations"],
  [/^\/rates/, "customers-and-prices/route-rates"],
  [/^\/trucks\/new$/, "fleet-and-people/add-a-truck"],
  [/^\/trucks\/[^/]+$/, "fleet-and-people/the-truck-page"],
  [/^\/trucks/, "fleet-and-people/trucks"],
  [/^\/staff/, "fleet-and-people/drivers-and-staff"],
  [/^\/attendance/, "fleet-and-people/attendance"],
  [/^\/maintenance/, "fleet-and-people/maintenance"],
  [/^\/invoices\/new$/, "money/create-an-invoice"],
  [/^\/invoices\/[^/]+$/, "money/the-invoice-page"],
  [/^\/invoices/, "money/invoices"],
  [/^\/payments/, "money/payments"],
  [/^\/expenses/, "money/expenses"],
  [/^\/payroll/, "money/payroll"],
  [/^\/cashflow/, "money/cash-flow"],
  [/^\/inventory/, "stock-and-reports/inventory"],
  [/^\/reports\/sales/, "stock-and-reports/sales-report"],
  [/^\/reports\/expenses/, "stock-and-reports/expenses-report"],
  [/^\/reports\/profit/, "stock-and-reports/profit-report"],
  [/^\/reports\/inventory/, "stock-and-reports/inventory-report"],
  [/^\/reports\/staff-daily/, "stock-and-reports/staff-daily-report"],
  [/^\/reports\/daily-operations/, "stock-and-reports/daily-operations-report"],
  [/^\/reports/, "stock-and-reports/reports-overview"],
  [/^\/settings\/account/, "account-and-settings/my-account"],
  [/^\/settings\/users/, "account-and-settings/users-and-roles"],
  [/^\/settings\/audit/, "account-and-settings/activity-log"],
  [/^\/settings\/ai/, "account-and-settings/ai-settings"],
  [/^\/settings/, "account-and-settings/my-account"],
  [/^\/help/, "help/faq"],
];

export function guideForPath(pathname: string): string {
  return PAGE_GUIDES.find(([re]) => re.test(pathname))?.[1] ?? "getting-started/welcome";
}
