/**
 * Things that need somebody's attention. The dashboard and the top-bar bell both
 * read from here, so the two always agree.
 */
import { db } from "@/lib/db";
import { canAccess } from "@/lib/auth/permissions";
import type { UserRole } from "@/generated/prisma/client";
import { docTypeLabels, DUE_SOON_DAYS } from "@/lib/fleet";
import { addDays, daysUntil, formatTZS, startOfDay } from "@/lib/format";
import { serviceDue } from "@/lib/truck-insights";

export type Alert = {
  id: string;
  kind: "document" | "service" | "stock" | "licence" | "invoice";
  severity: "danger" | "warning";
  title: string;
  detail: string;
  href: string;
  date?: Date | null;
};

type Kind = Alert["kind"];

/** Only alerts about pages the role can open. */
export function alertKinds(role: UserRole): Kind[] {
  const may = (path: string) => canAccess(role, path);
  const kinds: [Kind, boolean][] = [
    ["invoice", may("/invoices")],
    ["document", may("/trucks")],
    ["licence", may("/staff")],
    ["service", may("/trucks") || may("/maintenance")],
    ["stock", may("/inventory")],
  ];
  return kinds.filter(([, ok]) => ok).map(([k]) => k);
}

async function documentAlerts(): Promise<Alert[]> {
  const today = startOfDay();
  const docs = await db.truckDocument.findMany({
    where: { truck: { status: { not: "INACTIVE" } } },
    include: { truck: { select: { plateNumber: true } } },
    orderBy: { expiresAt: "desc" },
  });
  // A renewal is saved as a new record, so only the latest one of each type counts.
  // "Other" covers unrelated papers, which don't replace each other.
  const seen = new Set<string>();
  const latest = docs.filter((d) => {
    if (d.type === "OTHER") return true;
    const key = `${d.truckId}:${d.type}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return latest
    .filter((d) => daysUntil(d.expiresAt) <= DUE_SOON_DAYS)
    .map((d) => ({
      id: `document:${d.id}`,
      kind: "document",
      severity: d.expiresAt < today ? "danger" : "warning",
      title: `${d.truck.plateNumber}: ${docTypeLabels[d.type]}`,
      detail: d.expiresAt < today ? "Expired" : "Expiring soon",
      href: `/trucks/${d.truckId}`,
      date: d.expiresAt,
    }));
}

async function licenceAlerts(): Promise<Alert[]> {
  const today = startOfDay();
  const drivers = await db.employee.findMany({
    where: { status: "ACTIVE", role: "DRIVER", licenceExpiry: { lte: addDays(today, DUE_SOON_DAYS) } },
    select: { id: true, fullName: true, licenceExpiry: true },
  });
  return drivers.map((e) => ({
    id: `licence:${e.id}`,
    kind: "licence",
    severity: e.licenceExpiry! < today ? "danger" : "warning",
    title: `${e.fullName}: driving licence`,
    detail: e.licenceExpiry! < today ? "Expired" : "Expiring soon",
    href: `/staff/${e.id}`,
    date: e.licenceExpiry,
  }));
}

async function serviceAlerts(role: UserRole): Promise<Alert[]> {
  const services = await db.serviceRecord.findMany({
    where: { doneAt: null, truck: { status: { not: "INACTIVE" } } },
    include: { truck: { select: { plateNumber: true, odometerKm: true } } },
  });
  return services.flatMap<Alert>((s) => {
    const due = serviceDue(s, s.truck.odometerKm);
    if (due.urgency === "ok") return [];
    return {
      id: `service:${s.id}`,
      kind: "service",
      severity: due.urgency === "overdue" ? "danger" : "warning",
      title: `${s.truck.plateNumber}: ${s.title}`,
      detail: due.label,
      href: canAccess(role, "/trucks") ? `/trucks/${s.truckId}` : "/maintenance",
      date: s.dueDate,
    };
  });
}

async function stockAlerts(): Promise<Alert[]> {
  const items = await db.inventoryItem.findMany({
    where: { isActive: true, reorderLevel: { gt: 0 } },
    select: { id: true, name: true, quantity: true, reorderLevel: true, unit: true },
  });
  return items
    .filter((i) => i.quantity <= i.reorderLevel)
    .map((i) => ({
      id: `stock:${i.id}`,
      kind: "stock",
      severity: i.quantity === 0 ? "danger" : "warning",
      title: i.name,
      detail: `${i.quantity} ${i.unit} left (reorder at ${i.reorderLevel})`,
      href: "/inventory",
    }));
}

async function invoiceAlerts(): Promise<Alert[]> {
  const invoices = await db.invoice.findMany({
    where: { status: { in: ["SENT", "PARTIAL"] }, dueDate: { lt: startOfDay() } },
    include: { customer: { select: { name: true } }, payments: { select: { amount: true } } },
  });
  return invoices.map((i) => {
    const late = -daysUntil(i.dueDate);
    const balance = i.total - i.payments.reduce((s, p) => s + p.amount, 0);
    return {
      id: `invoice:${i.id}`,
      kind: "invoice",
      severity: "danger",
      title: `${i.number}: ${i.customer.name}`,
      detail: `${formatTZS(balance)} overdue by ${late} day${late === 1 ? "" : "s"}`,
      href: `/invoices/${i.id}`,
      date: i.dueDate,
    };
  });
}

/** Most pressing first: expired or overdue, then the oldest date. */
export async function getAlerts(role: UserRole, kinds: Kind[] = alertKinds(role)): Promise<Alert[]> {
  const load: Record<Kind, () => Promise<Alert[]>> = {
    invoice: invoiceAlerts,
    document: documentAlerts,
    licence: licenceAlerts,
    service: () => serviceAlerts(role),
    stock: stockAlerts,
  };
  const groups = await Promise.all(kinds.map((k) => load[k]()));
  const rank = (a: Alert) => (a.severity === "danger" ? 0 : 1);
  const time = (a: Alert) => a.date?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return groups.flat().sort((a, b) => rank(a) - rank(b) || time(a) - time(b));
}
