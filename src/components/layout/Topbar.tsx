"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ThemeToggle } from "./ThemeToggle";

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
}: {
  onToggleMini: () => void;
  onToggleMobile: () => void;
  mini: boolean;
}) {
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
          <div className="me-auto hidden lg:flex">
            <TodayLabel />
          </div>

          <div className="header-item">
            <ThemeToggle />
          </div>

          <div className="header-item">
            <Link
              href="/jobs/new"
              className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1"
            >
              <i className="icon-plus" /> New Job
            </Link>
          </div>

          <div className="header-item hidden sm:flex items-center gap-2 ps-2">
            <div className="size-8 rounded-full bg-primary-transparent text-primary font-semibold text-xs flex items-center justify-center">
              CE
            </div>
            <div className="leading-tight">
              <p className="text-[13px] font-semibold text-title mb-0">Chief Executive Operator</p>
              <p className="text-[11px] text-default mb-0">Owner</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
