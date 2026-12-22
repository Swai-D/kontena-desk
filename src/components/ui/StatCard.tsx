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
    <div className="bg-white border border-border-color rounded-md p-3 sm:p-4">
      <div className={`size-9 bg-${tone} rounded-md flex items-center justify-center mb-3`}>
        <i className={`ph-duotone ph-${icon} text-xl text-white`} />
      </div>
      <p className="text-xs text-default mb-1">{label}</p>
      <h3 className="text-2xl max-lg:text-lg font-bold break-words text-gray-900 mb-2">{value}</h3>
      {footer ? (
        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-2 border-t border-border-color text-default">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
