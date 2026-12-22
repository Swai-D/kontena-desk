import "server-only";
import { canAccess } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { parseLocalDate, todayInputValue } from "@/lib/jobs";

const DAY = 86_400_000;
export const darDay = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date(d));
export const darMonth = (d: Date | string) => darDay(d).slice(0, 7);

export type Range = { from: string; to: string; start: Date; end: Date };

/** A from/to pair of yyyy-mm-dd days (inclusive). Defaults to the start of this month until today. */
export function parseRange(sp: { from?: string; to?: string }, defaultFrom?: string): Range {
  const today = todayInputValue();
  let from = sp.from && parseLocalDate(sp.from) ? sp.from : (defaultFrom ?? `${today.slice(0, 8)}01`);
  let to = sp.to && parseLocalDate(sp.to) ? sp.to : today;
  if (to < from) [from, to] = [to, from];
  return { from, to, start: parseLocalDate(from)!, end: new Date(parseLocalDate(to)!.getTime() + DAY) };
}

/** One day (yyyy-mm-dd, not in the future) as a range. */
export function parseDay(value: string | undefined): { day: string; start: Date; end: Date } {
  const today = todayInputValue();
  const day = value && parseLocalDate(value) && value <= today ? value : today;
  const start = parseLocalDate(day)!;
  return { day, start, end: new Date(start.getTime() + DAY) };
}

export const shiftDay = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * DAY).toISOString().slice(0, 10);

const csvCell = (v: string | number | null | undefined) => {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Stop spreadsheets from running text that starts like a formula.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** A CSV download for a report, only if the signed-in user may open that report. */
export async function csvResponse(pathname: string, filename: string, build: () => Promise<(string | number | null)[][]>): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!canAccess(user.role, pathname)) return new Response("Not allowed.", { status: 403 });
  const rows = await build();
  const body = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" } });
}
