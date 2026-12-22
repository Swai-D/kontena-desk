"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { NavItem, NavSection } from "@/lib/nav";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

function SubmenuItem({ item, pathname, onNavigate }: { item: NavItem; pathname: string; onNavigate: () => void }) {
  const childActive = item.children!.some((c) => isActive(pathname, c.href));
  const [open, setOpen] = useState(childActive);
  const expanded = open || childActive;

  return (
    <li className="submenu">
      <a
        href={item.href}
        className={`${childActive ? "active " : ""}${expanded ? "subdrop" : ""}`}
        onClick={(e) => {
          e.preventDefault();
          setOpen(!expanded);
        }}
      >
        <i className={`ph-duotone ph-${item.icon}`} />
        <span>{item.label}</span>
        <span className="menu-arrow" />
      </a>
      <ul style={{ display: expanded ? "block" : "none" }}>
        {item.children!.map((child) => (
          <li key={child.href}>
            <Link
              href={child.href}
              onClick={onNavigate}
              className={
                // "All Jobs" (/jobs) should not stay active on /jobs/new.
                pathname === child.href ||
                (child.href !== item.href && pathname.startsWith(child.href + "/"))
                  ? "active"
                  : ""
              }
            >
              {child.label}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

let hideTimer: ReturnType<typeof setTimeout> | undefined;

/** Show the scrollbar while scrolling, hide it shortly after the user stops. */
function flashScrollbar(event: React.UIEvent<HTMLDivElement>) {
  const menu = event.currentTarget;
  menu.dataset.scrolling = "true";
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => delete menu.dataset.scrolling, 900);
}

export function Sidebar({
  navigation,
  onToggleMini,
  onClose,
}: {
  navigation: NavSection[];
  onToggleMini: () => void;
  onClose: () => void;
}) {
  const pathname = usePathname();

  return (
    <aside className="sidebar" id="sidebar">
      <div className="sidebar-logo">
        <div className="flex items-center">
          <Link href="/" className="logo logo-normal">
            <img src="/assets/img/logo.svg" alt="Kontena Desk" />
          </Link>
          <Link href="/" className="logo-small">
            <img src="/assets/img/logo-small.svg" alt="Kontena Desk" />
          </Link>
          <Link href="/" className="dark-logo">
            <img src="/assets/img/logo-white.svg" alt="Kontena Desk" />
          </Link>
        </div>
        <button
          type="button"
          id="toggle_btn"
          className="sidenav-toggle-btn btn border-0 p-0 active"
          aria-label="Collapse sidebar"
          onClick={onToggleMini}
        >
          <i className="icon icon-panel-right-open align-middle" />
        </button>
        <button type="button" className="sidebar-close" aria-label="Close menu" onClick={onClose}>
          <i className="icon icon-x align-middle" />
        </button>
      </div>

      <div className="sidebar-inner" onScroll={flashScrollbar}>
        <div id="sidebar-menu" className="sidebar-menu">
          <ul role="menu" aria-label="Main navigation">
            {navigation.map((section) => (
              <SectionBlock key={section.title} title={section.title}>
                {section.items.map((item) =>
                  item.children ? (
                    <SubmenuItem key={item.href} item={item} pathname={pathname} onNavigate={onClose} />
                  ) : (
                    <li key={item.href}>
                      <Link href={item.href} onClick={onClose} className={isActive(pathname, item.href) ? "active" : ""}>
                        <i className={`ph-duotone ph-${item.icon}`} />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  ),
                )}
              </SectionBlock>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}

function SectionBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <li className="menu-title">
        <span>{title}</span>
      </li>
      {children}
    </>
  );
}
