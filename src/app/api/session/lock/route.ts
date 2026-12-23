import { destroySession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Locking ends the session on the server; unlocking is a normal sign-in with the same account. */
export async function POST() {
  await destroySession();
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
