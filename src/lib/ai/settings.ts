import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { decryptKey, encryptKey } from "./crypto";
import { AI_ROLES, DEFAULT_AI_SETTINGS, PROVIDERS, PROVIDER_IDS, type AiSettingsData, type ProviderId } from "./providers";

type StoredKeys = Partial<Record<ProviderId, { enc: string; last4: string }>>;

export async function getAiSettings(): Promise<AiSettingsData> {
  const row = await db.aiSettings.findUnique({ where: { id: 1 } });
  const saved = (row?.data ?? {}) as Partial<AiSettingsData>;
  const merged = { ...DEFAULT_AI_SETTINGS, ...saved, models: { ...(saved.models ?? {}) } } as AiSettingsData;
  if (!PROVIDER_IDS.includes(merged.provider)) merged.provider = DEFAULT_AI_SETTINGS.provider;
  merged.roles = (merged.roles ?? []).filter((r) => AI_ROLES.includes(r));
  return merged;
}

export function modelFor(s: AiSettingsData, provider: ProviderId = s.provider): string {
  return (s.models[provider] ?? "").trim() || PROVIDERS[provider].defaultModel;
}

/** For the settings page: which providers have a key, and only the last 4 characters of it. */
export async function keyStatus(): Promise<Partial<Record<ProviderId, string>>> {
  const row = await db.aiSettings.findUnique({ where: { id: 1 } });
  const keys = (row?.keys ?? {}) as StoredKeys;
  const out: Partial<Record<ProviderId, string>> = {};
  for (const id of PROVIDER_IDS) if (keys[id]) out[id] = keys[id]!.last4;
  return out;
}

/** The real key, for server-side calls only. Returns null if none is saved or it cannot be unlocked. */
export async function getApiKey(provider: ProviderId): Promise<string | null> {
  const row = await db.aiSettings.findUnique({ where: { id: 1 } });
  const k = ((row?.keys ?? {}) as StoredKeys)[provider];
  return k ? decryptKey(k.enc) : null;
}

export async function setApiKey(provider: ProviderId, plain: string): Promise<void> {
  const row = await db.aiSettings.findUnique({ where: { id: 1 } });
  const keys = { ...((row?.keys ?? {}) as StoredKeys), [provider]: { enc: encryptKey(plain), last4: plain.slice(-4) } };
  await db.aiSettings.upsert({ where: { id: 1 }, create: { id: 1, keys }, update: { keys } });
}

export async function removeApiKey(provider: ProviderId): Promise<void> {
  const row = await db.aiSettings.findUnique({ where: { id: 1 } });
  const keys = { ...((row?.keys ?? {}) as StoredKeys) };
  delete keys[provider];
  await db.aiSettings.upsert({ where: { id: 1 }, create: { id: 1, keys }, update: { keys } });
}

export async function saveAiSettings(data: AiSettingsData): Promise<void> {
  await db.aiSettings.upsert({ where: { id: 1 }, create: { id: 1, data }, update: { data } });
}

const num = (label: string, min: number, max: number, int = true) =>
  z.coerce
    .number({ error: `${label} must be a number.` })
    .refine((n) => Number.isFinite(n), `${label} must be a number.`)
    .refine((n) => (int ? Number.isInteger(n) : true), `${label} must be a whole number.`)
    .refine((n) => n >= min && n <= max, `${label} must be between ${min} and ${max}.`);

const schema = z.object({
  provider: z.enum(PROVIDER_IDS as [ProviderId, ...ProviderId[]], { error: "Pick a provider." }),
  model: z.string().trim().max(120, "Model name is too long."),
  language: z.string().trim().min(2, "Enter a language.").max(40, "Language is too long."),
  temperature: num("Creativity (temperature)", 0, 2, false),
  maxTokens: num("Longest answer (tokens)", 256, 64000),
  timeoutSeconds: num("Time limit (seconds)", 10, 300),
  dailyLimit: num("Daily limit", 1, 10000),
  hourlyPerUser: num("Hourly limit per person", 1, 1000),
  customBaseUrl: z.string().trim().max(300),
  systemPrompt: z.string().trim().min(100, "The instructions are too short (at least 100 characters).").max(12000, "The instructions are too long (at most 12,000 characters)."),
});

export type ParsedAiForm = { ok: true; data: AiSettingsData } | { ok: false; error: string };

/** Checks the settings form. `current` supplies the model names of the other providers. */
export function parseAiForm(form: FormData, current: AiSettingsData): ParsedAiForm {
  const r = schema.safeParse(Object.fromEntries(form));
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  const v = r.data;
  if (v.provider === "custom") {
    let u: URL | null = null;
    try {
      u = new URL(v.customBaseUrl);
    } catch {}
    if (!u || u.protocol !== "https:") return { ok: false, error: "The custom endpoint must be a full https:// address." };
    if (!v.model) return { ok: false, error: "Enter the model name for the custom endpoint." };
  }
  const roles = AI_ROLES.filter((role) => form.get(`role_${role}`) === "on");
  if (!roles.includes("OWNER")) roles.unshift("OWNER");
  return {
    ok: true,
    data: {
      provider: v.provider,
      models: { ...current.models, [v.provider]: v.model },
      language: v.language,
      temperature: v.temperature,
      maxTokens: v.maxTokens,
      timeoutSeconds: v.timeoutSeconds,
      dailyLimit: v.dailyLimit,
      hourlyPerUser: v.hourlyPerUser,
      customBaseUrl: v.provider === "custom" ? v.customBaseUrl.replace(/\/+$/, "") : current.customBaseUrl,
      systemPrompt: v.systemPrompt,
      roles,
    },
  };
}
