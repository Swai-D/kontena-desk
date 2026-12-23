import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { getAlerts } from "@/lib/queries/alerts";

export const dynamic = "force-dynamic";

export type Notice = { id: string; kind: string; severity: "danger" | "warning"; title: string; detail: string; href: string };

const SHOWN = 30;

/** What the bell shows: only the things this user's role can open. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const alerts = await getAlerts(user.role);
  const items: Notice[] = alerts.slice(0, SHOWN).map(({ date, ...a }) => ({
    ...a,
    // For invoices the detail already says how late it is.
    detail: date && a.kind !== "invoice" ? `${a.detail} · ${formatDate(date)}` : a.detail,
  }));
  return NextResponse.json({ items, total: alerts.length }, { headers: { "Cache-Control": "no-store" } });
}
