import "server-only";
import { PROVIDERS, type AiSettingsData, type ProviderId } from "./providers";
import { modelFor } from "./settings";

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ModelResult = { ok: true; text: string; tokensIn: number | null; tokensOut: number | null; ms: number } | { ok: false; error: string; ms: number };

/** Where requests go. AI_BASE_<PROVIDER> (e.g. AI_BASE_OPENAI) points a provider at a test server. */
export function baseUrl(provider: ProviderId, s: AiSettingsData): string {
  const override = process.env[`AI_BASE_${provider.toUpperCase()}`];
  if (override) return override.replace(/\/+$/, "");
  return (provider === "custom" ? s.customBaseUrl : PROVIDERS[provider].base).replace(/\/+$/, "");
}

function friendly(status: number, body: string): string {
  if (status === 401 || status === 403) return "The provider rejected the API key. Check that the key is correct and still active.";
  if (status === 404) return "The provider does not know that model name. Pick another model or press Refresh models.";
  if (status === 429) return "The provider says there are too many requests or the account has no credit left. Try again later or check the account's billing.";
  let detail = "";
  try {
    const j = JSON.parse(body);
    detail = String(j?.error?.message ?? j?.message ?? "").slice(0, 200);
  } catch {}
  return `The provider returned an error (${status}).${detail ? " " + detail : ""}`;
}

async function post(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** One plain request/answer exchange with the configured model (no tools yet). */
export async function callModel(opts: { s: AiSettingsData; apiKey: string; system: string; messages: ChatMessage[]; maxTokens?: number }): Promise<ModelResult> {
  const { s, apiKey, system, messages } = opts;
  const provider = s.provider;
  const api = PROVIDERS[provider].api;
  const model = modelFor(s);
  const base = baseUrl(provider, s);
  const maxTokens = opts.maxTokens ?? s.maxTokens;
  const started = Date.now();
  const ms = () => Date.now() - started;
  try {
    if (api === "anthropic") {
      const res = await post(`${base}/v1/messages`, { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        { model, max_tokens: maxTokens, temperature: Math.min(1, s.temperature), system, messages }, s.timeoutSeconds * 1000);
      const text = await res.text();
      if (!res.ok) return { ok: false, error: friendly(res.status, text), ms: ms() };
      const j = JSON.parse(text);
      const out = (j.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("\n").trim();
      return { ok: true, text: out, tokensIn: j.usage?.input_tokens ?? null, tokensOut: j.usage?.output_tokens ?? null, ms: ms() };
    }
    if (api === "gemini") {
      const res = await post(`${base}/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": apiKey },
        { systemInstruction: { parts: [{ text: system }] }, contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
          generationConfig: { temperature: s.temperature, maxOutputTokens: maxTokens } }, s.timeoutSeconds * 1000);
      const text = await res.text();
      if (!res.ok) return { ok: false, error: friendly(res.status, text), ms: ms() };
      const j = JSON.parse(text);
      const out = (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
      return { ok: true, text: out, tokensIn: j.usageMetadata?.promptTokenCount ?? null, tokensOut: j.usageMetadata?.candidatesTokenCount ?? null, ms: ms() };
    }
    // OpenAI-compatible. Some models reject temperature or max_tokens, so retry once without what they refuse.
    const headers: Record<string, string> = { authorization: `Bearer ${apiKey}` };
    if (provider === "openrouter") headers["X-Title"] = "Kontena Desk";
    const msgs = [{ role: "system", content: system }, ...messages];
    const tokenField = provider === "openai" ? "max_completion_tokens" : "max_tokens";
    const body: Record<string, unknown> = { model, messages: msgs, temperature: s.temperature, [tokenField]: maxTokens };
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await post(`${base}/chat/completions`, headers, body, s.timeoutSeconds * 1000);
      const text = await res.text();
      if (res.ok) {
        const j = JSON.parse(text);
        return { ok: true, text: String(j.choices?.[0]?.message?.content ?? "").trim(), tokensIn: j.usage?.prompt_tokens ?? null, tokensOut: j.usage?.completion_tokens ?? null, ms: ms() };
      }
      if (res.status === 400 && /temperature/i.test(text) && "temperature" in body) { delete body.temperature; continue; }
      if (res.status === 400 && /max_tokens|max_completion_tokens/i.test(text)) {
        const other = tokenField in body ? tokenField : null;
        if (other) { const v = body[other]; delete body[other]; body[other === "max_tokens" ? "max_completion_tokens" : "max_tokens"] = v; continue; }
      }
      return { ok: false, error: friendly(res.status, text), ms: ms() };
    }
    return { ok: false, error: "The provider kept refusing the request settings.", ms: ms() };
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return { ok: false, error: aborted ? `The provider did not answer within ${s.timeoutSeconds} seconds.` : "Could not reach the provider. Check the internet connection and the endpoint address.", ms: ms() };
  }
}

/** Model names the provider offers, for the Refresh models button. */
export async function listModels(provider: ProviderId, s: AiSettingsData, apiKey: string): Promise<{ ok: true; models: string[] } | { ok: false; error: string }> {
  const api = PROVIDERS[provider].api;
  const base = baseUrl(provider, s);
  if (!base) return { ok: false, error: "Enter the endpoint address first." };
  try {
    const headers: Record<string, string> = api === "anthropic" ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" } : api === "gemini" ? { "x-goog-api-key": apiKey } : { authorization: `Bearer ${apiKey}` };
    const url = api === "anthropic" ? `${base}/v1/models?limit=100` : `${base}/models`;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20000);
    const res = await fetch(url, { headers, signal: ctl.signal }).finally(() => clearTimeout(t));
    const text = await res.text();
    if (!res.ok) return { ok: false, error: friendly(res.status, text) };
    const j = JSON.parse(text);
    const raw: string[] = api === "gemini"
      ? (j.models ?? []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent")).map((m: { name: string }) => m.name.replace(/^models\//, ""))
      : (j.data ?? []).map((m: { id: string }) => m.id);
    return { ok: true, models: raw.filter(Boolean).sort() };
  } catch {
    return { ok: false, error: "Could not reach the provider to get its model list." };
  }
}
