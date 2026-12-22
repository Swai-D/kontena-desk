"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { NavSection } from "@/lib/nav";
import { ThemeToggle } from "./ThemeToggle";
import { logout } from "@/lib/auth/actions";
import type { ShellUser } from "./AppShell";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

const noopSubscribe = () => () => {};

/** Today's date, rendered only in the browser so it always uses the user's own day. */
function TodayLabel() {
  const label = useSyncExternalStore(
    noopSubscribe,
    () =>
      new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(
        new Date(),
      ),
    () => "",
  );
  return <p className="text-[13px] text-title mb-0">{label}</p>;
}

export function Topbar({
  onToggleMini,
  onToggleMobile,
  mini,
  user,
  navigation,
}: {
  navigation: NavSection[];
  onToggleMini: () => void;
  onToggleMobile: () => void;
  mini: boolean;
  user: ShellUser;
}) {
  const [panel, setPanel] = useState<"search" | "profile" | null>(null);
  const [query, setQuery] = useState("");
  const close = () => { setPanel(null); setQuery(""); };
  const pages = navigation
    .flatMap((s) => s.items)
    .flatMap((i) => i.children ?? [i])
    .filter((p) => p.label.toLowerCase().includes(query.trim().toLowerCase()));
  const avatar = (
    <span className="size-8 rounded-full bg-primary-transparent text-primary font-semibold text-xs flex items-center justify-center">
      {initials(user.name)}
    </span>
  );

  return (
    <header className="navbar-header flex items-center max-lg:w-full">
      <div className="topbar-menu flex items-center justify-between w-full gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            id="mobile_btn"
            className="mobile-btn lg:hidden"
            aria-label="Open menu"
            onClick={onToggleMobile}
          >
            <i className="icon icon-menu" />
          </button>

          <Link href="/" className="logo">
            <span className="logo-light">
              <span className="logo-lg">
                <img src="/assets/img/logo.svg" alt="Kontena Desk" />
              </span>
              <span className="logo-sm">
                <img src="/assets/img/logo-small.svg" alt="Kontena Desk" />
              </span>
            </span>
            <span className="logo-dark">
              <span className="logo-lg">
                <img src="/assets/img/logo-white.svg" alt="Kontena Desk" />
              </span>
            </span>
          </Link>

          <button
            type="button"
            className="sidenav-toggle-btn topbar-link shrink-0 size-9 text-[20px] items-center justify-center rounded-full"
            aria-label="Toggle sidebar"
            onClick={onToggleMini}
          >
            <i className={`ph-duotone ${mini ? "ph-arrow-right" : "ph-arrow-left"}`} />
          </button>
        </div>

        <div className="flex items-center gap-2 lg:w-full">
          <div className="header-item me-auto hidden lg:flex items-center gap-3">
            <div className="bg-white border border-border-color rounded-md py-[6px] px-2 flex items-center gap-2">
              <span className="bg-dark size-5 rounded-md flex items-center justify-center">
                <i className="ph-duotone ph-truck text-white text-[12px]" />
              </span>
              <p className="text-[13px] text-title mb-0">Kontena Desk</p>
            </div>
            <TodayLabel />
          </div>

          <div className="header-item">
            <ThemeToggle />
          </div>

          <div className="header-item">
            <button type="button" className="topbar-link items-center justify-center" aria-label="Search pages" onClick={() => setPanel("search")}>
              <i className="ph-duotone ph-magnifying-glass" />
            </button>
          </div>

          <div className="header-item">
            <Link
              href="/jobs/new"
              className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1"
            >
              <i className="icon-plus" /> New Job
            </Link>
          </div>

          <div className="header-item relative">
            <button type="button" className="flex items-center bg-transparent border-0 p-0 cursor-pointer" aria-label="Account menu" aria-expanded={panel === "profile"} onClick={() => setPanel(panel === "profile" ? null : "profile")}>
              {avatar}
            </button>
            {panel === "profile" ? (
              <>
                <div className="fixed inset-0" onClick={close} />
                <div className="absolute bg-white border border-border-color shadow rounded-md p-2 z-[80]" style={{ right: 0, top: "calc(100% + 8px)", width: 220 }}>
                  <div className="flex items-center gap-2 p-2 mb-1 border-b border-border-color">
                    {avatar}
                    <div className="leading-tight">
                      <p className="text-[13px] font-semibold text-title mb-0">{user.name}</p>
                      <p className="text-[11px] text-default mb-0">{user.roleLabel}</p>
                    </div>
                  </div>
                  <Link href="/settings/account" onClick={close} className="flex items-center gap-2 px-2 py-[6px] rounded-md text-xs text-gray-900 hover:bg-light">
                    <i className="ph-duotone ph-user-circle" /> My account
                  </Link>
                  <form action={logout}>
                    <button type="submit" className="w-full flex items-center gap-2 px-2 py-[6px] rounded-md text-xs text-danger bg-transparent border-0 cursor-pointer hover:bg-light">
                      <i className="ph-duotone ph-sign-out" /> Sign out
                    </button>
                  </form>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
      {panel === "search" ? (
        <div role="dialog" aria-modal="true" aria-label="Search pages" className="fixed inset-0 z-[80] p-3 flex justify-center items-start" style={{ background: "rgba(0,0,0,.45)", height: "100dvh" }} onClick={close} onKeyDown={(e) => e.key === "Escape" && close()}>
          <div className="w-full bg-white border border-border-color rounded-md p-3" style={{ maxWidth: 460, marginTop: "10vh" }} onClick={(e) => e.stopPropagation()}>
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search pages" aria-label="Search pages" className="w-full px-3 py-2 text-sm border border-border-color rounded-md bg-white mb-2" />
            <ul className="overflow-y-auto mb-0" style={{ maxHeight: "50vh" }}>
              {pages.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} onClick={close} className="block px-2 py-2 rounded-md text-sm text-gray-900 hover:bg-light">{p.label}</Link>
                </li>
              ))}
              {pages.length === 0 ? <li className="px-2 py-2 text-xs text-default">No page matches that.</li> : null}
            </ul>
          </div>
        </div>
      ) : null}
    </header>
  );
}
