/** A form that stays folded away until needed, so the list is what you see first. */
export function AddPanel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <details className="kd-add">
      <summary>
        <span className="kd-add-icon"><i className="ph ph-plus" /></span>
        <span>
          <span className="block text-sm font-semibold text-title">{title}</span>
          {hint ? <span className="block text-xs text-default">{hint}</span> : null}
        </span>
        <i className="ph ph-caret-down kd-add-caret" />
      </summary>
      <div className="kd-add-body">{children}</div>
    </details>
  );
}
