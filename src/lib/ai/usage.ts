import "server-only";
import { db } from "@/lib/db";
import { getAiSettings } from "./settings";

export async function recordRun(r: { userId: string | null; kind: "test" | "chat"; provider: string; model: string; ok: boolean; error?: string | null; tokensIn?: number | null; tokensOut?: number | null; ms?: number | null; toolCalls?: number }) {
  await db.aiRun.create({ data: { userId: r.userId, kind: r.kind, provider: r.provider, model: r.model, ok: r.ok, error: r.error?.slice(0, 300) ?? null, tokensIn: r.tokensIn ?? null, tokensOut: r.tokensOut ?? null, ms: r.ms ?? null, toolCalls: r.toolCalls ?? 0 } });
}

/** Returns a plain-English reason when a chat request must wait, or null when it may go ahead. */
export async function limitBlock(userId: string): Promise<string | null> {
  const s = await getAiSettings();
  const day = new Date(Date.now() - 24 * 3600_000);
  const hour = new Date(Date.now() - 3600_000);
  const [today, mine] = await Promise.all([
    db.aiRun.count({ where: { kind: "chat", createdAt: { gte: day } } }),
    db.aiRun.count({ where: { kind: "chat", userId, createdAt: { gte: hour } } }),
  ]);
  if (today >= s.dailyLimit) return `The company has used its daily limit of ${s.dailyLimit} assistant questions. It resets as the last 24 hours roll over; the owner can raise the limit in Settings > AI Assistant.`;
  if (mine >= s.hourlyPerUser) return `You have asked ${s.hourlyPerUser} questions in the last hour, which is the limit per person. Please try again a little later.`;
  return null;
}

export async function usageSummary() {
  const since = new Date(Date.now() - 30 * 24 * 3600_000);
  const rows = await db.aiRun.findMany({ where: { createdAt: { gte: since } }, select: { kind: true, ok: true, tokensIn: true, tokensOut: true, createdAt: true } });
  const dayAgo = Date.now() - 24 * 3600_000;
  return {
    last24h: rows.filter((r) => r.kind === "chat" && r.createdAt.getTime() >= dayAgo).length,
    chats30d: rows.filter((r) => r.kind === "chat").length,
    failed30d: rows.filter((r) => !r.ok).length,
    tokensIn30d: rows.reduce((a, r) => a + (r.tokensIn ?? 0), 0),
    tokensOut30d: rows.reduce((a, r) => a + (r.tokensOut ?? 0), 0),
  };
}
