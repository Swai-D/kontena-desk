import { askAdvisor } from "@/lib/ai/advisor";
import { canAccess } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const headers = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ ok: false, error: "Please sign in again." }, { status: 401, headers });
    if (!canAccess(user.role, "/assistant")) return Response.json({ ok: false, error: "You don't have access to the AI Advisor." }, { status: 403, headers });
    let body: { message?: unknown; conversationId?: unknown };
    try { body = await req.json(); } catch { return Response.json({ ok: false, error: "Bad request." }, { status: 400, headers }); }
    const r = await askAdvisor(user, typeof body.conversationId === "string" ? body.conversationId : null, typeof body.message === "string" ? body.message : "");
    if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: r.status, headers });
    return Response.json({ ok: true, conversationId: r.conversationId, reply: r.reply, toolsUsed: r.toolsUsed }, { headers });
  } catch (e) {
    console.error("AI advisor request failed:", e);
    return Response.json({ ok: false, error: "The assistant could not answer just now. Please try again." }, { status: 500, headers });
  }
}
