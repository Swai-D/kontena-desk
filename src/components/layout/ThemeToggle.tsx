"use client";

import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

// The theme lives on <html data-theme="…"> because the template CSS keys off it.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const getSnapshot = (): Theme =>
  document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";

const getServerSnapshot = (): Theme => "light";

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("data-theme", next);
    } catch {
      /* storage can be unavailable (private mode) — the toggle still works for this visit */
    }
  }

  return (
    <button
      type="button"
      className="topbar-link items-center justify-center light-dark-mode"
      aria-label="Toggle light/dark mode"
      onClick={toggle}
    >
      <i className={`ph-duotone ${theme === "dark" ? "ph-sun" : "ph-moon"}`} />
    </button>
  );
}
