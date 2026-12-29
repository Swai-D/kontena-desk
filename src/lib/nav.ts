import type { UserRole } from "@/generated/prisma/client";
import { canAccess } from "@/lib/auth/permissions";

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
    items: [
      { label: "Dashboard", href: "/", icon: "squares-four" },
      { label: "AI Advisor", href: "/assistant", icon: "sparkle" },
    ],
  },
  {
    title: "My work",
    items: [{ label: "My Jobs", href: "/driver", icon: "truck" }],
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
      { label: "Locations", href: "/locations", icon: "map-pin" },
      { label: "Route Rates", href: "/rates", icon: "path" },
    ],
  },
  {
    title: "Fleet & People",
    items: [
      { label: "Trucks", href: "/trucks", icon: "truck" },
      { label: "Trailers", href: "/trailers", icon: "truck-trailer" },
      { label: "Live Tracking", href: "/tracking", icon: "map-trifold" },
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
      { label: "Overdue Follow-up", href: "/receivables", icon: "bell-ringing" },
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
          { label: "Profit Report", href: "/reports/profit" },
          { label: "Inventory Report", href: "/reports/inventory" },
          { label: "Staff Daily Report", href: "/reports/staff-daily" },
          { label: "Daily Operations", href: "/reports/daily-operations" },
        ],
      },
    ],
  },
  {
    title: "System",
    items: [
      {
        label: "Settings",
        href: "/settings",
        icon: "gear",
        children: [
          { label: "My Account", href: "/settings/account" },
          { label: "Users", href: "/settings/users" },
          { label: "Import Data", href: "/settings/import" },
          { label: "Activity Log", href: "/settings/audit" },
          { label: "AI Assistant", href: "/settings/ai" },
          { label: "System Status", href: "/settings/system" },
        ],
      },
      { label: "Help", href: "/help", icon: "lifebuoy" },
    ],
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

/** The sidebar a given role should see: allowed pages only, no empty sections. */
export function navigationFor(role: UserRole): NavSection[] {
  return navigation
    .map((section) => ({
      ...section,
      // "My Jobs" is only for driver logins; everyone else uses the full Jobs pages.
      items: section.items.filter((item) => item.href !== "/driver" || role === "DRIVER"),
    }))
    .map((section) => ({
      ...section,
      items: section.items
        .map((item) =>
          item.children
            ? { ...item, children: item.children.filter((c) => canAccess(role, c.href)) }
            : item,
        )
        .filter((item) => (item.children ? item.children.length > 0 : canAccess(role, item.href))),
    }))
    .filter((section) => section.items.length > 0);
}
