"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireAccess } from "@/lib/auth/session";
import { callModel } from "@/lib/ai/client";
import { aiSecretReady } from "@/lib/ai/crypto";
import { PROVIDERS, PROVIDER_IDS, type ProviderId } from "@/lib/ai/providers";
import { getAiSettings, getApiKey, modelFor, parseAiForm, removeApiKey, saveAiSettings, setApiKey } from "@/lib/ai/settings";
import { recordRun } from "@/lib/ai/usage";

const PAGE = "/settings/ai";

function done(kind: "ok" | "error", message: string): never {
  revalidatePath(PAGE);
  redirect(`${PAGE}?${kind}=${encodeURIComponent(message)}`);
}

/** Every action re-checks on the server that the caller really is an owner. */
async function requireOwner() {
  const user = await requireAccess(PAGE);
  if (user.role !== "OWNER") redirect("/forbidden");
  return user;
}

/** Save button and "Save and test the connection" button. `intent` says which one was pressed. */
export async function saveAi(formData: FormData): Promise<void> {
  const me = await requireOwner();
  const current = await getAiSettings();
  const parsed = parseAiForm(formData, current);
  if (!parsed.ok) done("error", parsed.error);
  const s = parsed.data;

  const typedKey = String(formData.get("apiKey") ?? "").trim();
  if (typedKey) {
    if (typedKey.length < 8 || /\s/.test(typedKey)) done("error", "That does not look like an API key. Paste it again without spaces.");
    if (!aiSecretReady()) done("error", "The key could not be saved because AI_KEY_SECRET is not set on the server. Add it (at least 32 random characters) to the server's variables first. Nothing was saved.");
  }

  await saveAiSettings(s);
  await audit(me, "ai.settings", "AiSettings", "1", `Saved AI assistant settings (${PROVIDERS[s.provider].label}, model ${modelFor(s)}).`);
  if (typedKey) {
    await setApiKey(s.provider, typedKey);
    await audit(me, "ai.key_set", "AiSettings", "1", `Saved an API key for ${PROVIDERS[s.provider].label}.`);
  }

  if (formData.get("intent") !== "test") done("ok", "AI assistant settings saved.");

  const key = await getApiKey(s.provider);
  if (!key) done("error", "Settings saved, but there is no API key for this provider yet, so the connection could not be tested.");
  const r = await callModel({ s, apiKey: key, system: "You are a connection test. Reply with the single word: ready.", messages: [{ role: "user", content: "Are you there?" }], maxTokens: 256 });
  await recordRun({ userId: me.id, kind: "test", provider: s.provider, model: modelFor(s), ok: r.ok, error: r.ok ? null : r.error, tokensIn: r.ok ? r.tokensIn : null, tokensOut: r.ok ? r.tokensOut : null, ms: r.ms });
  if (!r.ok) done("error", `Settings saved, but the connection test failed. ${r.error}`);
  done("ok", `Settings saved and the connection works. ${PROVIDERS[s.provider].label} answered in ${(r.ms / 1000).toFixed(1)} seconds.`);
}

export async function removeAiKey(formData: FormData): Promise<void> {
  const me = await requireOwner();
  const provider = String(formData.get("provider") ?? "") as ProviderId;
  if (!PROVIDER_IDS.includes(provider)) done("error", "Unknown provider.");
  await removeApiKey(provider);
  await audit(me, "ai.key_removed", "AiSettings", "1", `Removed the API key for ${PROVIDERS[provider].label}.`);
  done("ok", `The saved key for ${PROVIDERS[provider].label} was removed.`);
}
