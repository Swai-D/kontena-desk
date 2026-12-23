import { daysUntil } from "@/lib/format";
import type { Tone } from "@/components/ui/StatusBadge";

export const DUE_SOON_DAYS = 30;

/** How urgent a date is: already past, within 30 days, or fine. */
export function dueState(date: Date | string | null | undefined): { tone: Tone; label: string } | null {
  if (!date) return null;
  const d = daysUntil(date);
  if (d < 0) return { tone: "danger", label: `Overdue by ${-d} day${d === -1 ? "" : "s"}` };
  if (d === 0) return { tone: "danger", label: "Due today" };
  if (d <= DUE_SOON_DAYS) return { tone: "warning", label: `In ${d} day${d === 1 ? "" : "s"}` };
  return { tone: "success", label: `In ${d} days` };
}

export const docTypeLabels: Record<string, string> = {
  INSURANCE: "Insurance",
  ROAD_LICENCE: "Road licence",
  INSPECTION: "Inspection",
  LATRA_LICENCE: "LATRA licence",
  OTHER: "Other",
};

/**
 * A renewal is saved as a new record, so only the latest one of each type counts.
 * "Other" covers unrelated papers, which don't replace each other.
 */
export function latestDocuments<T extends { truckId: string; type: string; expiresAt: Date }>(docs: T[]): T[] {
  const seen = new Set<string>();
  return [...docs]
    .sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime())
    .filter((d) => {
      if (d.type === "OTHER") return true;
      const key = `${d.truckId}:${d.type}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .reverse();
}

/** Only allow sending people back to our own fleet pages. */
export function safeReturn(value: FormDataEntryValue | null, fallback: string): string {
  const v = typeof value === "string" ? value : "";
  return /^\/(trucks\/[A-Za-z0-9]+|maintenance)$/.test(v) ? v : fallback;
}
