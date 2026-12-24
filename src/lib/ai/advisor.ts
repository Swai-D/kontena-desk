import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import { roleLabels } from "@/lib/auth/permissions";
import { runAdvisor } from "./client";
import { getAiSettings, getApiKey, modelFor } from "./settings";
import { runTool, toolsForRole } from "./tools";
import { limitBlock, recordRun } from "./usage";

export const MESSAGE_MAX = 4000;
const HISTORY_MESSAGES = 16;

/** Why this person cannot use the assistant, or null if they can. */
export async function assistantBlock(user: CurrentUser): Promise<string | null> {
  const s = await getAiSettings();
  if (user.role === "DRIVER" || !s.roles.includes(user.role)) return "The owner has not turned the AI Advisor on for your role.";
  if (!(await getApiKey(s.provider))) return "The AI Advisor is not set up yet. Ask the owner to add a model and key in Settings > AI Assistant.";
  return null;
}

export type AskResult = { ok: true; conversationId: string; reply: string; toolsUsed: string[] } | { ok: false; error: string; status: number };

export async function askAdvisor(user: CurrentUser, conversationId: string | null, text: string): Promise<AskResult> {
  const message = text.trim();
  if (!message) return { ok: false, error: "Type a question first.", status: 400 };
  if (message.length > MESSAGE_MAX) return { ok: false, error: `Your question is too long (at most ${MESSAGE_MAX} characters).`, status: 400 };
  const blocked = await assistantBlock(user);
  if (blocked) return { ok: false, error: blocked, status: 403 };
  const wait = await limitBlock(user.id);
  if (wait) return { ok: false, error: wait, status: 429 };

  // A conversation belongs to one person; anyone else's id is treated as not found.
  let history: { role: "user" | "assistant"; content: string }[] = [];
  if (conversationId) {
    const c = await db.aiConversation.findFirst({ where: { id: conversationId, userId: user.id }, select: { id: true } });
    if (!c) return { ok: false, error: "That conversation was not found.", status: 404 };
    const prior = await db.aiMessage.findMany({ where: { conversationId }, orderBy: { createdAt: "desc" }, take: HISTORY_MESSAGES });
    history = prior.reverse().map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
  }

  const s = await getAiSettings();
  const apiKey = (await getApiKey(s.provider))!;
  const tools = toolsForRole(user.role);
  const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Dar_es_Salaam", dateStyle: "full" }).format(new Date());
  const system = `${s.systemPrompt}\n\nCONTEXT\nToday is ${today} (Dar es Salaam time). You are talking with ${user.name}, whose role is ${roleLabels[user.role]}. Default answer language: ${s.language}.`;

  const r = await runAdvisor({
    s, apiKey, system, history: [...history, { role: "user", content: message }],
    tools: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })),
    execute: (name, args) => runTool(name, args, user.role),
  });
  await recordRun({ userId: user.id, kind: "chat", provider: s.provider, model: modelFor(s), ok: r.ok, error: r.ok ? null : r.error, tokensIn: r.ok ? r.tokensIn : null, tokensOut: r.ok ? r.tokensOut : null, ms: r.ms, toolCalls: r.toolCalls });
  if (!r.ok) return { ok: false, error: r.error, status: 502 };

  // Saved only after a good answer, so a failed question leaves no half conversation behind.
  const id = conversationId ?? (await db.aiConversation.create({ data: { userId: user.id, title: message.replace(/\s+/g, " ").slice(0, 60) } })).id;
  await db.aiMessage.create({ data: { conversationId: id, role: "user", content: message } });
  await db.aiMessage.create({ data: { conversationId: id, role: "assistant", content: r.text, toolsUsed: r.toolsUsed } });
  await db.aiConversation.update({ where: { id }, data: { updatedAt: new Date() } });
  return { ok: true, conversationId: id, reply: r.text, toolsUsed: r.toolsUsed };
}

/** Plain labels for the "looked at" chips under an answer. */
export const TOOL_LABELS: Record<string, string> = {
  get_alerts: "Alerts", get_sales_summary: "Sales", get_monthly_trend: "Monthly trend", get_profit_by_truck_and_route: "Profit by truck and route",
  get_expenses_summary: "Expenses", get_receivables: "Money owed by customers", get_jobs_overview: "Jobs", get_fleet_status: "Fleet",
  get_staff_and_attendance: "Staff and attendance", get_payroll_summary: "Payroll", get_inventory_status: "Inventory", get_customer_profile: "Customer",
};

const SUGGESTIONS: [string, string][] = [
  ["get_monthly_trend", "How is the business trending over the last 6 months?"],
  ["get_profit_by_truck_and_route", "Which trucks and routes make the most profit this month?"],
  ["get_receivables", "Who owes us money and what should I chase first?"],
  ["get_expenses_summary", "Where is most of our money being spent this month?"],
  ["get_fleet_status", "Which trucks need attention soon?"],
  ["get_jobs_overview", "What jobs are open right now and is anything stuck?"],
  ["get_inventory_status", "What stock are we running low on?"],
  ["get_alerts", "What needs my attention today?"],
];
export function suggestionsFor(role: CurrentUser["role"]): string[] {
  const names = new Set(toolsForRole(role).map((t) => t.name));
  return SUGGESTIONS.filter(([t]) => names.has(t)).slice(0, 5).map(([, q]) => q);
}
