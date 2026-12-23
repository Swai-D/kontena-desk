export type MetricTone = "primary" | "success" | "info" | "warning" | "danger" | "purple" | "orange";

/** The one stat card used above lists and on detail pages. */
export function Metric({ label, value, sub, icon, tone = "primary", alert }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: string; tone?: MetricTone; alert?: boolean }) {
  return (
    <div className="bg-white border border-border-color rounded-md p-4">
      <div className={`size-9 bg-${tone} rounded-md flex items-center justify-center mb-3`}>
        <i className={`ph-duotone ph-${icon} text-xl text-white`} />
      </div>
      <div className="text-xs text-default mb-1">{label}</div>
      <div className={`text-2xl max-lg:text-lg font-bold break-words ${alert ? "text-danger" : "text-gray-900"}`}>{value}</div>
      {sub ? <div className="text-xs text-default">{sub}</div> : null}
    </div>
  );
}
