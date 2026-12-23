import { touchSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** The browser calls this every so often while the person is using the app (see IdleLock). */
export async function POST() {
  const alive = await touchSession();
  return new Response(null, { status: alive ? 204 : 401, headers: { "Cache-Control": "no-store" } });
}
