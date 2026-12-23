"use client";

import { useEffect } from "react";

/**
 * On phones each table row is shown as a card (see app.css). This copies the
 * column headings onto the cells so every value in a card still has its name.
 */
export function TableLabels() {
  useEffect(() => {
    let timer = 0;
    const label = () => {
      for (const table of document.querySelectorAll<HTMLTableElement>(".page-wrapper table")) {
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
        if (heads.length === 0) continue;
        table.classList.add("kd-stack");
        for (const row of table.querySelectorAll("tbody tr")) {
          [...row.children].forEach((cell, i) => cell.setAttribute("data-label", heads[i] ?? ""));
        }
      }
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
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  return null;
}
