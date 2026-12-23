"use client";

import { useCallback, useEffect, useState } from "react";
import { IdleLock } from "@/components/auth/IdleLock";
import { Sidebar } from "./Sidebar";
import { TableLabels } from "./TableLabels";
import { Topbar } from "./Topbar";
import type { NavSection } from "@/lib/nav";

export type ShellUser = { name: string; email: string; roleLabel: string };

export function AppShell({
  user,
  idleTimeoutMs,
  navigation,
  children,
}: {
  user: ShellUser;
  idleTimeoutMs: number;
  navigation: NavSection[];
  children: React.ReactNode;
}) {
  const [mini, setMini] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // The template styles collapse state from a class on <body>.
  useEffect(() => {
    document.body.classList.toggle("mini-sidebar", mini);
  }, [mini]);

  useEffect(() => {
    document.documentElement.classList.toggle("menu-opened", mobileOpen);
  }, [mobileOpen]);

  const toggleMini = useCallback(() => setMini((v) => !v), []);

  return (
    <div className={`main-wrapper${mobileOpen ? " slide-nav" : ""}`}>
      <IdleLock user={{ name: user.name, email: user.email }} timeoutMs={idleTimeoutMs} />
      <Topbar
        onToggleMini={toggleMini}
        onToggleMobile={() => setMobileOpen((v) => !v)}
        mini={mini}
        user={user}
        navigation={navigation}
      />
      <Sidebar navigation={navigation} onToggleMini={toggleMini} onClose={() => setMobileOpen(false)} />
      <div
        className={`sidebar-overlay${mobileOpen ? " opened" : ""}`}
        onClick={() => setMobileOpen(false)}
      />
      <TableLabels />
      <div className="page-wrapper">
        <main>
          <div className="p-3 lg:py-6 lg:px-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
