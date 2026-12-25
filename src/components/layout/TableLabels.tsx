"use client";

import { useEffect } from "react";

/**
 * On phones each table row is shown as a card (see app.css). This copies the
 * column headings onto the cells so every value in a card still has its name.
 */
export function TableLabels() {
  useEffect(() => {
    let timer = 0;
    let stopped = false;

    // React attaches a fiber to every DOM node once it has hydrated that node.
    // Changing SSR markup before then makes hydration report an attribute mismatch.
    const isHydrated = (el: Element) => {
      for (const key in el) {
        if (key.startsWith("__reactFiber$") || key.startsWith("__reactProps$")) return true;
      }
      return false;
    };

    const label = () => {
      if (stopped) return;
      let waiting = false;
      for (const table of document.querySelectorAll<HTMLTableElement>(".page-wrapper table")) {
        if (table.classList.contains("kd-stack")) continue;
        const cells = [...table.querySelectorAll<HTMLTableCellElement>("tbody td")];
        if (!isHydrated(table) || cells.some((cell) => !isHydrated(cell))) {
          waiting = true;
          continue;
        }
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
        if (heads.length === 0) continue;
        table.classList.add("kd-stack");
        for (const row of table.querySelectorAll("tbody tr")) {
          [...row.children].forEach((cell, i) => cell.setAttribute("data-label", heads[i] ?? ""));
        }
      }
      if (waiting) timer = window.setTimeout(label, 100);
    };

    // Wait for streamed pages to finish hydrating before touching their markup.
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(label, 150);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
    return () => {
      stopped = true;
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  return null;
}
