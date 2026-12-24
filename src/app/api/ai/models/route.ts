import { getCurrentUser } from "@/lib/auth/session";
import { listModels } from "@/lib/ai/client";
import { PROVIDER_IDS, type ProviderId } from "@/lib/ai/providers";
import { getAiSettings, getApiKey } from "@/lib/ai/settings";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Owner only: asks the provider which models the saved key can use. Never returns the key. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Please sign in again." }, { status: 401, headers });
  if (user.role !== "OWNER") return Response.json({ ok: false, error: "Only owners can do this." }, { status: 403, headers });
  const provider = new URL(req.url).searchParams.get("provider") as ProviderId;
  if (!PROVIDER_IDS.includes(provider)) return Response.json({ ok: false, error: "Unknown provider." }, { status: 400, headers });
  const key = await getApiKey(provider);
  if (!key) return Response.json({ ok: false, error: "Save an API key for this provider first." }, { headers });
  const s = await getAiSettings();
  return Response.json(await listModels(provider, s, key), { headers });
}
