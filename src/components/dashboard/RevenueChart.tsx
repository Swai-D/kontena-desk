"use client";

import { useEffect, useRef } from "react";
import type ApexCharts from "apexcharts";

type Props = { labels: string[]; revenue: number[]; expenses: number[]; names?: [string, string]; height?: number };

function cssColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 0 });

export function RevenueChart({ labels, revenue, expenses, names, height = 400 }: Props) {
  const first = names?.[0] ?? "Revenue";
  const second = names?.[1] ?? "Expenses";
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let chart: ApexCharts | undefined;
    let cancelled = false;

    async function render() {
      const { default: Apex } = await import("apexcharts");
      if (cancelled || !ref.current) return;
      chart?.destroy();
      chart = new Apex(ref.current, {
        chart: { type: "bar", height, toolbar: { show: false }, fontFamily: "inherit", background: "transparent" },
        series: [
          { name: first, data: revenue },
          { name: second, data: expenses },
        ],
        colors: [cssColor("--color-success", "#16a34a"), cssColor("--color-orange", "#f97316")],
        plotOptions: { bar: { columnWidth: "45%", borderRadius: 3 } },
        dataLabels: { enabled: false },
        legend: { show: false },
        grid: { borderColor: cssColor("--color-border-color", "#e8e9ec"), strokeDashArray: 3 },
        xaxis: {
          categories: labels,
          axisBorder: { show: false },
          axisTicks: { show: false },
          labels: { style: { colors: cssColor("--color-default", "#67707d") } },
        },
        yaxis: {
          labels: {
            formatter: (v: number) => compact.format(v),
            style: { colors: cssColor("--color-default", "#67707d") },
          },
        },
        tooltip: {
          theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
          y: { formatter: (v: number) => `TZS ${full.format(v)}` },
        },
      });
      await chart.render();
    }

    render();
    // Re-draw with fresh colours when the light/dark switch flips.
    const observer = new MutationObserver(() => render());
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // The sidebar collapsing changes the card width without a window resize.
    let frame = 0;
    const resizer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    });
    if (ref.current) resizer.observe(ref.current);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      resizer.disconnect();
      observer.disconnect();
      chart?.destroy();
    };
  }, [labels, revenue, expenses, first, second, height]);

  return <div ref={ref} />;
}
