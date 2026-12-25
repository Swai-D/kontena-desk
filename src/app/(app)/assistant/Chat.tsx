"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Markdown } from "./Markdown";

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; toolsUsed: string[] };
const REQUEST_TIMEOUT_MS = 310_000;

export function Chat({ conversationId, initial, suggestions, labels }: { conversationId: string | null; initial: ChatMessage[]; suggestions: string[]; labels: Record<string, string> }) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  async function send(q: string) {
    const message = q.trim();
    if (!message || busy) return;
    setError(""); setBusy(true); setText("");
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: "user", content: message, toolsUsed: [] }]);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch("/api/assistant/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, conversationId }), signal: ctl.signal });
      const j = await res.json().catch(() => ({
        ok: false,
        error: res.status === 504 || res.status === 408 ? "The assistant took too long to answer. Please try again." : "The server sent an unexpected reply.",
      }));
      if (!j.ok) { setError(j.error ?? "Something went wrong."); setMessages((m) => m.slice(0, -1)); setText(message); }
      else {
        setMessages((m) => [...m, { id: `a${Date.now()}`, role: "assistant", content: j.reply, toolsUsed: j.toolsUsed }]);
        if (!conversationId) router.replace(`/assistant?c=${j.conversationId}`); else router.refresh();
      }
    } catch (e) {
      const timedOut = e instanceof Error && e.name === "AbortError";
      setError(timedOut ? "The assistant took too long to answer. Please try again." : "Could not reach the server. Check your connection and try again.");
      setMessages((m) => m.slice(0, -1)); setText(message);
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <div className="bg-white border border-border-color rounded-md flex flex-col" style={{ minHeight: "60vh" }}>
      <div className="flex-1 p-4 space-y-4 overflow-y-auto" style={{ maxHeight: "62vh" }} data-testid="ai-messages">
        {!messages.length ? (
          <div className="text-center py-8">
            <i className="ph-duotone ph-sparkle text-primary text-[32px]" />
            <p className="font-bold text-title mt-2 mb-1">Ask about your business</p>
            <p className="text-sm text-default mb-4">I look at the real figures before I answer, and I only see what your role may see.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {suggestions.map((s) => <button key={s} type="button" onClick={() => send(s)} className="text-xs px-3 py-1.5 rounded-full border border-border-color bg-white text-title cursor-pointer">{s}</button>)}
            </div>
          </div>
        ) : null}
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "bg-primary text-white rounded-lg px-3 py-2 text-sm max-w-[85%] whitespace-pre-wrap" : "max-w-full"} data-role={m.role}>
              {m.role === "user" ? m.content : <Markdown text={m.content} />}
              {m.role === "assistant" && m.toolsUsed.length ? (
                <p className="text-[11px] text-default mt-2 mb-0">Looked at: {m.toolsUsed.map((t) => labels[t] ?? t).join(", ")}</p>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? <p className="text-sm text-default mb-0" data-testid="ai-busy"><i className="ph ph-circle-notch animate-spin" /> Looking at the numbers…</p> : null}
        <div ref={end} />
      </div>
      {error ? <p className="text-sm text-danger px-4 mb-2" role="alert">{error}</p> : null}
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="border-t border-border-color p-3 flex gap-2 items-end">
        <textarea
          value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={4000} aria-label="Your question" placeholder="Ask a question, e.g. How is the business doing this month?"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
          className="flex-1 px-3 py-2 text-sm border border-border-color rounded-md bg-white focus:outline-none focus:ring-0"
        />
        <button type="submit" disabled={busy || !text.trim()} className="px-4 py-2 text-sm font-semibold rounded-md bg-primary text-white disabled:opacity-50">Send</button>
      </form>
      <p className="text-[11px] text-default px-4 pb-3 mb-0">The assistant gives advice from your data. It can make mistakes, so check important figures on the report pages.</p>
    </div>
  );
}
