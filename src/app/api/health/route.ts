import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Railway's health check. Public on purpose (no session), so it only says whether the app can reach
 * its database and which build is running: nothing about users or data.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(
    { ok: true, build: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
