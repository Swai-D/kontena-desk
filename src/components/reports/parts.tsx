import Link from "next/link";
import { inputClass } from "@/components/ui/FormFields";

export const card = "bg-white border border-border-color rounded-md p-4";
export const th = "text-left py-2 px-2 font-semibold text-gray-900";
export const td = "py-2.5 px-2 text-xs text-default";

export function RangeFilter({ from, to, csvHref }: { from: string; to: string; csvHref?: string }) {
  return (
    <form className="flex flex-wrap items-center gap-2 mb-4">
      <input name="from" type="date" defaultValue={from} aria-label="From date" className={inputClass} style={{ maxWidth: "10rem" }} />
      <input name="to" type="date" defaultValue={to} aria-label="To date" className={inputClass} style={{ maxWidth: "10rem" }} />
      <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Show</button>
      {csvHref ? <a href={csvHref} className="btn-sm bg-white border border-border-color text-gray-900 inline-flex items-center gap-1" download>Download CSV</a> : null}
    </form>
  );
}

export function DayPicker({ base, day, today, prev, next }: { base: string; day: string; today: string; prev: string; next: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      <Link href={`${base}?date=${prev}`} className="btn-sm bg-white border border-border-color text-gray-900">← Previous day</Link>
      <form className="flex items-center gap-2">
        <input name="date" type="date" max={today} defaultValue={day} aria-label="Date" className={inputClass} style={{ width: "10.5rem" }} />
        <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 cursor-pointer">Go</button>
      </form>
      {day < today ? <Link href={`${base}?date=${next}`} className="btn-sm bg-white border border-border-color text-gray-900">Next day →</Link> : null}
      {day !== today ? <Link href={base} className="text-xs text-default">Today</Link> : null}
    </div>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className={card}>
      <div className="size-9 bg-primary rounded-md flex items-center justify-center mb-3">
        <i className="ph-duotone ph-chart-bar text-xl text-white" />
      </div>
      <div className="text-xs text-default mb-1">{label}</div>
      <div className="text-2xl max-lg:text-lg text-gray-900 font-bold break-words">{value}</div>
      {sub ? <div className="text-xs text-default">{sub}</div> : null}
    </div>
  );
}

/** A table cell value with a thin bar showing its share of the total. */
export function Share({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div style={{ minWidth: "6rem" }}>
      <span className="text-title">{pct}%</span>
      <div style={{ height: 4, background: "rgba(128,128,128,.2)", borderRadius: 2, marginTop: 2 }}>
        <div style={{ height: 4, width: `${pct}%`, background: "var(--color-primary)", borderRadius: 2 }} />
      </div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-default mb-0">{children}</p>;
}
