"use client";

/** Print in light colours even when the app is in dark mode. */
function printLight() {
  const root = document.documentElement;
  const theme = root.getAttribute("data-theme") ?? "light";
  root.setAttribute("data-theme", "light");
  window.addEventListener("afterprint", () => root.setAttribute("data-theme", theme), { once: true });
  window.print();
}

export function PrintButton({ className }: { className: string }) {
  return (
    <button type="button" className={className} onClick={printLight}>
      <i className="ph-duotone ph-printer" /> Print / PDF
    </button>
  );
}
