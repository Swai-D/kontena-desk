export function EmptyState({ children, icon = "folder-open" }: { children: React.ReactNode; icon?: string }) {
  return (
    <div className="kd-empty">
      <span><i className={`ph-duotone ph-${icon}`} /></span>
      <p className="text-sm text-default mb-0">{children}</p>
    </div>
  );
}
