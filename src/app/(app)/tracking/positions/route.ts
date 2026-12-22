import { NextResponse } from "next/server";
import { canAccess } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { trackingSnapshot } from "@/lib/tracking/snapshot";

export const dynamic = "force-dynamic";

/** Polled by the live map. The GPS provider key stays on the server. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!canAccess(user.role, "/tracking")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  return NextResponse.json(await trackingSnapshot(), { headers: { "Cache-Control": "no-store" } });
}
