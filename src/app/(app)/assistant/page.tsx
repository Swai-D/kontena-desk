import Link from "next/link";
import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { assistantBlock, suggestionsFor, TOOL_LABELS } from "@/lib/ai/advisor";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { Chat } from "./Chat";
import { deleteConversation } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI Advisor" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireAccess("/assistant");
  const sp = await searchParams;
  const blocked = await assistantBlock(user);
  if (blocked) {
    return (
      <>
        <PageHeader title="AI Advisor" subtitle="Ask questions about how the business is doing." />
        <div className="bg-white border border-border-color rounded-md p-4 text-sm" data-testid="ai-blocked">
          <p className="mb-2">{blocked}</p>
          {user.role === "OWNER" ? <Link href="/settings/ai" className="text-primary underline">Open AI Assistant settings</Link> : null}
        </div>
      </>
    );
  }
  // Only this person's own conversations are ever loaded.
  const conversations = await db.aiConversation.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 40 });
  const current = sp.c ? conversations.find((c) => c.id === sp.c) ?? (await db.aiConversation.findFirst({ where: { id: sp.c, userId: user.id } })) : null;
  const messages = current ? await db.aiMessage.findMany({ where: { conversationId: current.id }, orderBy: { createdAt: "asc" } }) : [];

  return (
    <>
      <PageHeader title="AI Advisor" subtitle="Ask about sales, costs, trucks, customers and cash. Answers come from your company's own data, limited to what your role may see." />
      <div className="grid lg:grid-cols-[16rem_1fr] gap-4 items-start">
        <aside className="bg-white border border-border-color rounded-md p-3">
          <Link href="/assistant" className="block text-center text-sm font-semibold px-3 py-2 rounded-md bg-primary text-white mb-3">New chat</Link>
          <p className="text-[11px] text-default mb-2">Only you can see your chats.</p>
          <ul className="list-none p-0 m-0 space-y-1" data-testid="ai-history">
            {conversations.length === 0 ? <li className="text-xs text-default">No chats yet.</li> : null}
            {conversations.map((c) => (
              <li key={c.id} className={`flex items-center gap-1 rounded-md px-2 py-1 ${c.id === current?.id ? "bg-gray-100" : ""}`}>
                <Link href={`/assistant?c=${c.id}`} className="flex-1 min-w-0 text-sm text-title no-underline">
                  <span className="block truncate">{c.title}</span>
                  <span className="block text-[11px] text-default">{formatDate(c.updatedAt)}</span>
                </Link>
                <form action={deleteConversation}>
                  <input type="hidden" name="id" value={c.id} />
                  <ConfirmButton title="Delete this chat?" message="The chat and its answers will be removed for good." aria-label={`Delete chat ${c.title}`} className="bg-transparent border-0 p-1 cursor-pointer text-danger"><i className="ph ph-trash" /></ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </aside>
        <Chat
          key={current?.id ?? "new"} conversationId={current?.id ?? null}
          initial={messages.map((m) => ({ id: m.id, role: m.role === "assistant" ? "assistant" : "user", content: m.content, toolsUsed: m.toolsUsed }))}
          suggestions={suggestionsFor(user.role)} labels={TOOL_LABELS}
        />
      </div>
    </>
  );
}
