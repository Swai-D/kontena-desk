"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Notice } from "@/app/(app)/notifications/route";
import { alertIcon } from "./alert-icons";

const REFRESH_MS = 5 * 60 * 1000;

export function NotificationBell({ open, onToggle, onClose }: { open: boolean; onToggle: () => void; onClose: () => void }) {
  const pathname = usePathname();
  const [data, setData] = useState<{ items: Notice[]; total: number } | null>(null);
  const [failed, setFailed] = useState(false);

  // The layout stays mounted between pages, so reload on each page, on opening, and now and then.
  useEffect(() => {
    let stale = false;
    const load = () =>
      fetch("/notifications", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => {
          if (stale) return;
          setData(d);
          setFailed(false);
        })
        .catch(() => !stale && setFailed(true));
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, [pathname, open]);

  const total = data?.total ?? 0;

  return (
    <div className="header-item relative flex">
      <button type="button" className="bg-light border border-border-color rounded-md size-8 flex items-center justify-center relative cursor-pointer" aria-label={total ? `Notifications (${total})` : "Notifications"} aria-expanded={open} onClick={onToggle}>
        <i className="ph-duotone ph-bell" />
        {total ? <span className="kd-bell-count bg-danger">{total > 9 ? "9+" : total}</span> : null}
      </button>
      {open ? (
        <>
          <div className="fixed inset-0" onClick={onClose} />
          <div className="kd-bell-panel bg-white border border-border-color shadow rounded-md p-2 z-[80]">
            <div className="flex items-center justify-between px-2 pb-2 border-b border-border-color">
              <p className="text-sm font-bold text-title mb-0">Notifications</p>
              {total ? <span className="text-[11px] text-default">{total}</span> : null}
            </div>
            {!data ? (
              <p className="text-xs text-default mb-0 p-2">{failed ? "Could not load notifications." : "Loading…"}</p>
            ) : !total ? (
              <p className="text-xs text-default mb-0 p-2">Nothing needs your attention.</p>
            ) : (
              <div className="kd-bell-list">
                {data.items.map((n) => (
                  <Link key={n.id} href={n.href} onClick={onClose} className="flex items-center gap-2 p-2 rounded-md hover:bg-light">
                    <span className={`size-9 rounded-md flex items-center justify-center shrink-0 ${n.severity === "danger" ? "bg-danger-transparent" : "bg-warning-transparent"}`}>
                      <i className={`ph-duotone ph-${alertIcon[n.kind as keyof typeof alertIcon]} ${n.severity === "danger" ? "text-danger" : "text-warning"}`} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-title truncate">{n.title}</span>
                      <span className="block text-[11px] text-default">{n.detail}</span>
                    </span>
                  </Link>
                ))}
                {total > data.items.length ? (
                  <p className="text-[11px] text-default mb-0 p-2">And {total - data.items.length} more.</p>
                ) : null}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
