"use client";

import { useEffect, useRef } from "react";
import type ApexCharts from "apexcharts";

type Slice = { label: string; value: number; tone: string };

/** The template's donut with a total in the middle, plus a legend. */
export function DonutChart({ slices, totalLabel }: { slices: Slice[]; totalLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(slices);
  const total = slices.reduce((n, s) => n + s.value, 0);

  useEffect(() => {
    let chart: ApexCharts | undefined;
    let cancelled = false;
    const data: Slice[] = JSON.parse(key);

    async function render() {
      const { default: Apex } = await import("apexcharts");
      if (cancelled || !ref.current) return;
      const css = getComputedStyle(document.documentElement);
      const color = (n: string) => css.getPropertyValue(`--color-${n}`).trim();
      chart?.destroy();
      chart = new Apex(ref.current, {
        chart: { type: "donut", height: 160, width: 160, fontFamily: "inherit", background: "transparent" },
        series: data.map((s) => s.value),
        labels: data.map((s) => s.label),
        colors: data.map((s) => color(s.tone)),
        stroke: { width: 0 },
        dataLabels: { enabled: false },
        legend: { show: false },
        theme: { mode: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light" },
        plotOptions: {
          pie: {
            donut: {
              size: "75%",
              labels: {
                show: true,
                value: { color: color("title"), fontSize: "20px", fontWeight: 700 },
                total: { show: true, label: totalLabel, color: color("default"), fontSize: "11px" },
              },
            },
          },
        },
      });
      await chart.render();
    }

    render();
    const observer = new MutationObserver(() => render());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      cancelled = true;
      observer.disconnect();
      chart?.destroy();
    };
  }, [key, totalLabel]);

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {total ? <div ref={ref} /> : <p className="text-xs text-default mb-0">Nothing to chart yet.</p>}
      <ul className="flex-1 space-y-2 mb-0">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 text-default">
              <span className={`size-2 rounded-full bg-${s.tone}`} />
              {s.label}
            </span>
            <span className="font-bold text-gray-900">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
