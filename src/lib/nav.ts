export type NavItem = {
  label: string;
  href: string;
  icon: string; // phosphor duotone icon name, e.g. "squares-four"
  children?: { label: string; href: string }[];
};

export type NavSection = { title: string; items: NavItem[] };

export const navigation: NavSection[] = [
  {
    title: "Main",
    items: [{ label: "Dashboard", href: "/", icon: "squares-four" }],
  },
  {
    title: "Operations",
    items: [
      {
        label: "Jobs",
        href: "/jobs",
        icon: "package",
        children: [
          { label: "All Jobs", href: "/jobs" },
          { label: "New Job", href: "/jobs/new" },
        ],
      },
      { label: "Customers", href: "/customers", icon: "buildings" },
      { label: "Route Rates", href: "/rates", icon: "path" },
    ],
  },
  {
    title: "Fleet & People",
    items: [
      { label: "Trucks", href: "/trucks", icon: "truck" },
      { label: "Drivers & Staff", href: "/staff", icon: "users-three" },
      { label: "Attendance", href: "/attendance", icon: "calendar-check" },
      { label: "Maintenance", href: "/maintenance", icon: "wrench" },
    ],
  },
  {
    title: "Finance",
    items: [
      { label: "Invoices", href: "/invoices", icon: "receipt" },
      { label: "Payments", href: "/payments", icon: "money" },
      { label: "Expenses", href: "/expenses", icon: "gas-pump" },
      { label: "Payroll", href: "/payroll", icon: "wallet" },
      { label: "Cash Flow", href: "/cashflow", icon: "chart-line-up" },
    ],
  },
  {
    title: "Stock",
    items: [{ label: "Inventory", href: "/inventory", icon: "cube" }],
  },
  {
    title: "Reports",
    items: [
      {
        label: "Reports",
        href: "/reports",
        icon: "chart-bar",
        children: [
          { label: "Sales Report", href: "/reports/sales" },
          { label: "Expenses Report", href: "/reports/expenses" },
          { label: "Inventory Report", href: "/reports/inventory" },
          { label: "Staff Daily Report", href: "/reports/staff-daily" },
          { label: "Daily Operations", href: "/reports/daily-operations" },
        ],
      },
    ],
  },
  {
    title: "System",
    items: [{ label: "Settings", href: "/settings", icon: "gear" }],
  },
];

/** Every route that is in the navigation — used to render "coming soon" pages. */
export function findNavLabel(pathname: string): string | null {
  for (const section of navigation) {
    for (const item of section.items) {
      if (item.href === pathname) return item.label;
      for (const child of item.children ?? []) if (child.href === pathname) return child.label;
    }
  }
  return null;
}
