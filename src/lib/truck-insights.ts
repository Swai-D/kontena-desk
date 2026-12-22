/**
 * Figures for the truck page, worked out only from records the app really has.
 * Where there is not enough data a figure is null and the page says so.
 */
import { addDays, daysUntil, startOfDay } from "@/lib/format";
import { docTypeLabels, DUE_SOON_DAYS } from "@/lib/fleet";

export const WINDOW_DAYS = 30;
export const DUE_SOON_KM = 1000;

type Trip = { status: string; scheduledAt: Date; startedAt: Date | null; deliveredAt: Date | null };

const dayKey = (d: Date) => startOfDay(d).getTime();

/** Delivered trips per day for the last 30 days, and the share of those days the truck moved. */
export function tripStats(jobs: Trip[]) {
  const today = startOfDay();
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => ({ date: addDays(today, i - WINDOW_DAYS + 1), trips: 0 }));
  const index = new Map(days.map((d, i) => [d.date.getTime(), i]));
  const busy = new Set<number>();
  let trips = 0;
  for (const j of jobs) {
    if (j.status === "DELIVERED") {
      const i = index.get(dayKey(j.deliveredAt ?? j.scheduledAt));
      if (i !== undefined) {
        days[i].trips++;
        trips++;
        busy.add(days[i].date.getTime());
      }
    }
    if (j.status === "IN_TRANSIT") busy.add(today.getTime());
  }
  return { days, trips, utilization: Math.round((busy.size / WINDOW_DAYS) * 100) };
}

type Spend = { category: string; amount: number; litres: number | null; odometerKm: number | null; date: Date };

/**
 * km/L and cost per km need two fuel fills with an odometer reading.
 * km/L: distance between first and last reading over the litres bought after the first one.
 * Cost per km: everything spent on the truck after the first reading, up to the last.
 */
export function runningCosts(expenses: Spend[]) {
  const fills = expenses
    .filter((e) => e.category === "FUEL" && e.odometerKm)
    .sort((a, b) => a.odometerKm! - b.odometerKm!);
  if (fills.length < 2) return { kmPerLitre: null, costPerKm: null };
  const first = fills[0];
  const last = fills[fills.length - 1];
  const km = last.odometerKm! - first.odometerKm!;
  if (km <= 0) return { kmPerLitre: null, costPerKm: null };
  const between = fills.slice(1);
  // A fill without litres would make km/L look better than it is.
  const litres = between.every((f) => f.litres) ? between.reduce((s, f) => s + f.litres!, 0) : 0;
  const spent = expenses
    .filter((e) => e !== first && e.date >= first.date && e.date <= last.date)
    .reduce((s, e) => s + e.amount, 0);
  return { kmPerLitre: litres ? km / litres : null, costPerKm: spent ? Math.round(spent / km) : null };
}

type Service = { id: string; title: string; dueDate: Date | null; dueOdometerKm: number | null };
export type Urgency = "overdue" | "soon" | "ok";

/** A scheduled service can be due by date, by odometer, or both: report whichever is more pressing. */
export function serviceDue(s: Service, odometerKm: number): { urgency: Urgency; label: string } {
  const days = s.dueDate ? daysUntil(s.dueDate) : null;
  // An odometer of 0 means it was never entered, so distance cannot be judged.
  const km = s.dueOdometerKm !== null && odometerKm > 0 ? s.dueOdometerKm - odometerKm : null;
  const n = (v: number) => v.toLocaleString("en-US");
  if (km !== null && km <= 0) return { urgency: "overdue", label: km === 0 ? "Due now" : `Overdue by ${n(-km)} km` };
  if (days !== null && days < 0) return { urgency: "overdue", label: `Overdue by ${-days} day${days === -1 ? "" : "s"}` };
  const kmSoon = km !== null && km <= DUE_SOON_KM;
  const daysSoon = days !== null && days <= DUE_SOON_DAYS;
  const urgency: Urgency = kmSoon || daysSoon ? "soon" : "ok";
  if (days !== null && !(kmSoon && !daysSoon)) {
    return { urgency, label: days === 0 ? "Due today" : `Due in ${days} day${days === 1 ? "" : "s"}` };
  }
  if (km !== null) return { urgency, label: `Due in ${n(km)} km` };
  return { urgency, label: s.dueOdometerKm !== null ? `Due at ${n(s.dueOdometerKm)} km` : "Scheduled" };
}

export type Check = { urgency: Urgency; title: string; detail: string; anchor: "documents" | "services" };

/**
 * A simple rule-based score out of 100. It reflects paperwork and service dates,
 * not the mechanical condition of the truck (there are no sensors).
 */
export function healthScore(truck: {
  status: string;
  odometerKm: number;
  documents: { type: string; expiresAt: Date }[];
  services: (Service & { doneAt: Date | null })[];
}) {
  const checks: Check[] = [];
  let score = 100;

  // Only the newest document of each type counts: an old expired one has been renewed.
  const latest = new Map<string, Date>();
  for (const d of truck.documents) {
    const seen = latest.get(d.type);
    // "Other" can hold unrelated papers, so keep each of those.
    const key = d.type === "OTHER" ? `OTHER-${d.expiresAt.getTime()}` : d.type;
    if (!seen || d.expiresAt > seen) latest.set(key, d.expiresAt);
  }
  for (const [key, expiresAt] of latest) {
    const type = key.startsWith("OTHER") ? "OTHER" : key;
    const name = docTypeLabels[type] ?? type;
    const n = daysUntil(expiresAt);
    if (n < 0) {
      score -= 20;
      checks.push({ urgency: "overdue", title: `${name} has expired`, detail: `Expired ${-n} day${n === -1 ? "" : "s"} ago. Renew before the next trip.`, anchor: "documents" });
    } else if (n <= DUE_SOON_DAYS) {
      score -= 7;
      checks.push({ urgency: "soon", title: `${name} expiring soon`, detail: n === 0 ? "Expires today." : `Expires in ${n} day${n === 1 ? "" : "s"}.`, anchor: "documents" });
    }
  }
  if (latest.size === 0) {
    score -= 10;
    checks.push({ urgency: "soon", title: "No documents recorded", detail: "Add insurance and road licence to track expiry.", anchor: "documents" });
  }

  for (const s of truck.services.filter((s) => !s.doneAt)) {
    const due = serviceDue(s, truck.odometerKm);
    if (due.urgency === "ok") continue;
    score -= due.urgency === "overdue" ? 15 : 5;
    checks.push({ urgency: due.urgency, title: s.title, detail: `${due.label}.`, anchor: "services" });
  }

  if (truck.status === "MAINTENANCE") {
    score -= 15;
    checks.push({ urgency: "soon", title: "Marked under maintenance", detail: "Not available for new jobs.", anchor: "services" });
  }

  const value = Math.max(0, score);
  checks.sort((a, b) => Number(b.urgency === "overdue") - Number(a.urgency === "overdue"));
  return { score: value, rating: value >= 75 ? "Good" : value >= 50 ? "Fair" : "Poor", checks };
}
