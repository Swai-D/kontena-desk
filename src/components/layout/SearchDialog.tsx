"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SearchHit } from "@/app/(app)/search/route";
import type { NavSection } from "@/lib/nav";

type Found = { q: string; hits: SearchHit[]; failed: boolean };

export function SearchDialog({ navigation, onClose }: { navigation: NavSection[]; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found>({ q: "", hits: [], failed: false });
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const abort = new AbortController();
    // A short pause, so a request is not sent for every key.
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/search?q=${encodeURIComponent(q)}`, { signal: abort.signal, cache: "no-store" });
        if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error();
        setFound({ q, hits: (await res.json()).hits, failed: false });
      } catch {
        if (!abort.signal.aborted) setFound({ q, hits: [], failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q]);

  const pages = navigation
    .flatMap((s) => s.items)
    .flatMap((i) => i.children ?? [i])
    .filter((p) => p.label.toLowerCase().includes(q.toLowerCase()))
    .map((p) => ({ group: "Pages", href: p.href, title: p.label, detail: "", icon: "icon" in p && typeof p.icon === "string" ? p.icon : "arrow-right" }));
  // Answers for an older query are never shown under a newer one.
  const current = found.q === q && q.length >= 2;
  const results = [...(current ? found.hits : []), ...pages];
  const searching = q.length >= 2 && !current;

  return (
    <div role="dialog" aria-modal="true" aria-label="Search" className="fixed inset-0 z-[80] p-3 flex justify-center items-start" style={{ background: "rgba(0,0,0,.45)", height: "100dvh" }} onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="w-full bg-white border border-border-color rounded-md p-3" style={{ maxWidth: 520, marginTop: "8vh" }} onClick={(e) => e.stopPropagation()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!searching && results[0]) {
              router.push(results[0].href);
              onClose();
            }
          }}
        >
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Job, container, plate, customer, invoice…" aria-label="Search" className="w-full px-3 py-2 text-sm border border-border-color rounded-md bg-white mb-2" />
        </form>
        <div className="overflow-y-auto" style={{ maxHeight: "60vh" }} aria-live="polite">
          {searching ? <p className="px-2 py-1 text-xs text-default mb-0">Searching…</p> : null}
          {current && found.failed ? <p className="px-2 py-1 text-xs text-danger mb-0">Search is not working right now. Check your connection.</p> : null}
          {results.map((r, i) => (
            <div key={`${r.group}-${r.href}`}>
              {results[i - 1]?.group !== r.group ? <p className="px-2 pt-2 pb-1 text-[11px] font-semibold text-default uppercase mb-0">{r.group}</p> : null}
              <Link href={r.href} onClick={onClose} className="flex items-center gap-2 px-2 py-2 rounded-md text-sm text-gray-900 hover:bg-light">
                <i className={`ph-duotone ph-${r.icon} text-default`} />
                <span className="font-semibold">{r.title}</span>
                {r.detail ? <span className="text-xs text-default ms-auto text-end">{r.detail}</span> : null}
              </Link>
            </div>
          ))}
          {!searching && !found.failed && results.length === 0 ? <p className="px-2 py-2 text-xs text-default mb-0">Nothing matches that.</p> : null}
        </div>
      </div>
    </div>
  );
}
