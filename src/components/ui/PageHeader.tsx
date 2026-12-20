export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-3 lg:mb-6">
      <div>
        <h1 className="text-gray-900 text-xl font-bold mb-0">{title}</h1>
        {subtitle ? <p className="text-xs text-default mb-0 mt-1">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}
