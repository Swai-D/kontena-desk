export function StatCard({
  label,
  value,
  icon,
  tone,
  footer,
}: {
  label: string;
  value: string;
  icon: string; // phosphor icon name
  tone: "primary" | "success" | "info" | "warning" | "danger" | "purple" | "orange" | "pink";
  footer?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-border-color rounded-md p-4">
      <div className="flex justify-between mb-2 items-center">
        <div>
          <p className="text-xs text-default mb-1">{label}</p>
          <h3 className="text-xl font-bold text-gray-900 mb-0">{value}</h3>
        </div>
        <div className={`size-9 rounded-md bg-${tone}-transparent flex items-center justify-center shrink-0`}>
          <i className={`ph-duotone ph-${icon} text-${tone}`} />
        </div>
      </div>
      {footer ? (
        <div className="flex items-center gap-2 text-[11px] pt-2 border-t border-border-color text-default">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
