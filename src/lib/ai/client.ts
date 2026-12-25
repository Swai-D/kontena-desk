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

/** POSTs JSON and reads the whole reply inside the timeout. The timeout must cover the body too: some providers send headers early and then stall. */
async function post(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number): Promise<{ ok: boolean; status: number; text: string }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), Math.max(1, timeoutMs));
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    clearTimeout(t);
  }
}

export type ToolSpec = { name: string; description: string; parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] } };
export type ToolCall = { id: string; name: string; args: Record<string, unknown> };
/** The conversation in one neutral shape; each provider's own format is built from it. */
export type Item =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; calls: ToolCall[]; raw?: unknown }
  | { role: "tool"; results: { id: string; name: string; content: string }[] };
type StepResult = { ok: true; text: string; calls: ToolCall[]; raw?: unknown; tokensIn: number | null; tokensOut: number | null; ms: number } | { ok: false; error: string; ms: number };

const parseArgs = (v: unknown): Record<string, unknown> => {
  if (typeof v === "string") { try { const j = JSON.parse(v || "{}"); return j && typeof j === "object" ? j : {}; } catch { return {}; } }
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
};

/** One request to the model with the conversation so far. Returns its text and/or the tools it wants to call. */
async function step(opts: { s: AiSettingsData; apiKey: string; system: string; items: Item[]; tools?: ToolSpec[]; maxTokens?: number; timeoutMs?: number }): Promise<StepResult> {
  const { s, apiKey, system, items } = opts;
  const tools = opts.tools?.length ? opts.tools : undefined;
  const provider = s.provider;
  const api = PROVIDERS[provider].api;
  const model = modelFor(s);
  const base = baseUrl(provider, s);
  const maxTokens = opts.maxTokens ?? s.maxTokens;
  const started = Date.now();
  const timeoutMs = Math.max(1, opts.timeoutMs ?? s.timeoutSeconds * 1000);
  const deadline = started + timeoutMs;
  const left = () => Math.max(1, deadline - Date.now());
  const ms = () => Date.now() - started;
  try {
    if (api === "anthropic") {
      const messages = items.map((i) =>
        i.role === "user" ? { role: "user", content: i.text }
        : i.role === "assistant" ? { role: "assistant", content: [...(i.text ? [{ type: "text", text: i.text }] : []), ...i.calls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.args }))] }
        : { role: "user", content: i.results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content })) });
      const body: Record<string, unknown> = { model, max_tokens: maxTokens, temperature: Math.min(1, s.temperature), system, messages };
      if (tools) body.tools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }));
      const { ok, status, text } = await post(`${base}/v1/messages`, { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }, body, left());
      if (!ok) return { ok: false, error: friendly(status, text), ms: ms() };
      const j = JSON.parse(text);
      const blocks: { type: string; text?: string; id?: string; name?: string; input?: unknown }[] = j.content ?? [];
      return { ok: true, text: blocks.filter((x) => x.type === "text").map((x) => x.text).join("\n").trim(), calls: blocks.filter((x) => x.type === "tool_use").map((x) => ({ id: x.id!, name: x.name!, args: parseArgs(x.input) })), tokensIn: j.usage?.input_tokens ?? null, tokensOut: j.usage?.output_tokens ?? null, ms: ms() };
    }
    if (api === "gemini") {
      const contents = items.map((i) =>
        i.role === "user" ? { role: "user", parts: [{ text: i.text }] }
        : i.role === "assistant" ? { role: "model", parts: (i.raw as unknown[] | undefined) ?? [...(i.text ? [{ text: i.text }] : []), ...i.calls.map((c) => ({ functionCall: { name: c.name, args: c.args } }))] }
        : { role: "user", parts: i.results.map((r) => ({ functionResponse: { name: r.name, response: { result: parseArgs(r.content) } } })) });
      const body: Record<string, unknown> = { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: s.temperature, maxOutputTokens: maxTokens } };
      // Gemini rejects an empty parameter object, so tools without inputs are declared without one.
      if (tools) body.tools = [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, ...(Object.keys(t.parameters.properties).length ? { parameters: t.parameters } : {}) })) }];
      const { ok, status, text } = await post(`${base}/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": apiKey }, body, left());
      if (!ok) return { ok: false, error: friendly(status, text), ms: ms() };
      const j = JSON.parse(text);
      const parts: { text?: string; thought?: boolean; functionCall?: { name: string; args?: unknown } }[] = j.candidates?.[0]?.content?.parts ?? [];
      const calls = parts.filter((p) => p.functionCall).map((p, n) => ({ id: `g${n}`, name: p.functionCall!.name, args: parseArgs(p.functionCall!.args) }));
      return { ok: true, text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("").trim(), calls, raw: calls.length ? parts : undefined, tokensIn: j.usageMetadata?.promptTokenCount ?? null, tokensOut: j.usageMetadata?.candidatesTokenCount ?? null, ms: ms() };
    }
    // OpenAI-compatible. Some models reject temperature or max_tokens, so retry without what they refuse.
    const headers: Record<string, string> = { authorization: `Bearer ${apiKey}` };
    if (provider === "openrouter") headers["X-Title"] = "Kontena Desk";
    const messages: unknown[] = [{ role: "system", content: system }];
    for (const i of items) {
      if (i.role === "user") messages.push({ role: "user", content: i.text });
      else if (i.role === "assistant") messages.push({ role: "assistant", content: i.text || null, ...(i.calls.length ? { tool_calls: i.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}) });
      else for (const r of i.results) messages.push({ role: "tool", tool_call_id: r.id, content: r.content });
    }
    const tokenField = provider === "openai" ? "max_completion_tokens" : "max_tokens";
    const body: Record<string, unknown> = { model, messages, temperature: s.temperature, [tokenField]: maxTokens };
    if (tools) body.tools = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
    for (let attempt = 0; attempt < 3; attempt++) {
      const { ok, status, text } = await post(`${base}/chat/completions`, headers, body, left());
      if (ok) {
        const j = JSON.parse(text);
        const m = j.choices?.[0]?.message ?? {};
        const calls = (m.tool_calls ?? []).map((c: { id: string; function: { name: string; arguments: unknown } }) => ({ id: c.id, name: c.function.name, args: parseArgs(c.function.arguments) }));
        return { ok: true, text: String(m.content ?? "").trim(), calls, tokensIn: j.usage?.prompt_tokens ?? null, tokensOut: j.usage?.completion_tokens ?? null, ms: ms() };
      }
      if (status === 400 && /temperature/i.test(text) && "temperature" in body) { delete body.temperature; continue; }
      if (status === 400 && /max_tokens|max_completion_tokens/i.test(text)) {
        const cur = "max_tokens" in body ? "max_tokens" : "max_completion_tokens" in body ? "max_completion_tokens" : null;
        if (cur) { const v = body[cur]; delete body[cur]; body[cur === "max_tokens" ? "max_completion_tokens" : "max_tokens"] = v; continue; }
      }
      return { ok: false, error: friendly(status, text), ms: ms() };
    }
    return { ok: false, error: "The provider kept refusing the request settings.", ms: ms() };
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return { ok: false, error: aborted ? `The provider did not answer within ${Math.max(1, Math.round(timeoutMs / 1000))} seconds.` : "Could not reach the provider. Check the internet connection and the endpoint address.", ms: ms() };
  }
}

/** One plain request/answer exchange with the configured model (no tools). Used by the connection test. */
export async function callModel(opts: { s: AiSettingsData; apiKey: string; system: string; messages: ChatMessage[]; maxTokens?: number }): Promise<ModelResult> {
  const r = await step({ s: opts.s, apiKey: opts.apiKey, system: opts.system, items: opts.messages.map((m) => ({ role: "user", text: m.content })), maxTokens: opts.maxTokens });
  return r.ok ? { ok: true, text: r.text, tokensIn: r.tokensIn, tokensOut: r.tokensOut, ms: r.ms } : r;
}

export type AdvisorResult = { ok: true; text: string; toolsUsed: string[]; toolCalls: number; tokensIn: number; tokensOut: number; ms: number } | { ok: false; error: string; toolCalls: number; ms: number };
const MAX_STEPS = 8;
const MAX_BUDGET_SECONDS = 285;
const ADVISOR_TIMEOUT = "The assistant took too long to answer. Try a shorter question, or raise the time limit in Settings > AI Assistant.";

/** Asks the model, runs the tools it requests (read-only, limited to the person's role), and repeats until it answers. */
export async function runAdvisor(opts: { s: AiSettingsData; apiKey: string; system: string; history: ChatMessage[]; tools: ToolSpec[]; execute: (name: string, args: Record<string, unknown>) => Promise<string> }): Promise<AdvisorResult> {
  const items: Item[] = opts.history.map((m) => (m.role === "user" ? { role: "user", text: m.content } : { role: "assistant", text: m.content, calls: [] }));
  const used: string[] = [];
  let calls = 0, tin = 0, tout = 0, ms = 0;
  // One overall time limit for the whole answer, not one per model call, so tool loops cannot keep the spinner going for many minutes.
  const deadline = Date.now() + Math.min(Math.max(opts.s.timeoutSeconds, 10), MAX_BUDGET_SECONDS) * 1000;
  for (let n = 0; n <= MAX_STEPS; n++) {
    const left = deadline - Date.now();
    if (left <= 0) return { ok: false, error: ADVISOR_TIMEOUT, toolCalls: calls, ms };
    const last = n === MAX_STEPS;
    const r = await step({ s: opts.s, apiKey: opts.apiKey, system: last ? opts.system + "\n\nYou have gathered enough data. Answer now with what you have and say what is missing." : opts.system, items, tools: last ? undefined : opts.tools, timeoutMs: left });
    ms += r.ms;
    if (!r.ok) return { ok: false, error: Date.now() >= deadline - 250 ? ADVISOR_TIMEOUT : r.error, toolCalls: calls, ms };
    tin += r.tokensIn ?? 0; tout += r.tokensOut ?? 0;
    if (!r.calls.length) return { ok: true, text: r.text || "I could not produce an answer. Please try asking in a different way.", toolsUsed: used, toolCalls: calls, tokensIn: tin, tokensOut: tout, ms };
    items.push({ role: "assistant", text: r.text, calls: r.calls, raw: r.raw });
    const results = [];
    for (const c of r.calls) {
      calls++; if (!used.includes(c.name)) used.push(c.name);
      const remaining = deadline - Date.now();
      if (remaining <= 0) return { ok: false, error: ADVISOR_TIMEOUT, toolCalls: calls, ms };
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const content = await Promise.race([
          opts.execute(c.name, c.args),
          new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), remaining); }),
        ]);
        results.push({ id: c.id, name: c.name, content });
      } catch (e) {
        if (e instanceof Error && e.message === "timeout") return { ok: false, error: ADVISOR_TIMEOUT, toolCalls: calls, ms };
        throw e;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    items.push({ role: "tool", results });
  }
  return { ok: false, error: "The assistant did not finish. Please try again.", toolCalls: calls, ms };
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
    try {
      const res = await fetch(url, { headers, signal: ctl.signal });
      const text = await res.text();
      if (!res.ok) return { ok: false, error: friendly(res.status, text) };
      const j = JSON.parse(text);
      const raw: string[] = api === "gemini"
        ? (j.models ?? []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent")).map((m: { name: string }) => m.name.replace(/^models\//, ""))
        : (j.data ?? []).map((m: { id: string }) => m.id);
      return { ok: true, models: raw.filter(Boolean).sort() };
    } finally {
      clearTimeout(t);
    }
  } catch {
    return { ok: false, error: "Could not reach the provider to get its model list." };
  }
}
