const steps = [
  { id: "PENDING", label: "Pending", icon: "clock" },
  { id: "ASSIGNED", label: "Assigned", icon: "user-check" },
  { id: "IN_TRANSIT", label: "In transit", icon: "truck" },
  { id: "DELIVERED", label: "Delivered", icon: "check-circle" },
];

/** Where a job is on its journey. */
export function JobSteps({ status }: { status: string }) {
  if (status === "CANCELLED") {
    return <p role="status" className="text-sm text-danger bg-danger-transparent rounded-md px-3 py-2 mb-4">This job was cancelled.</p>;
  }
  const current = steps.findIndex((s) => s.id === status);
  return (
    <ol className="flex bg-white border border-border-color rounded-md p-4 mb-4">
      {steps.map((s, i) => (
        <li key={s.id} aria-current={i === current ? "step" : undefined} className="relative flex-1 text-center">
          {i > 0 ? (
            <span aria-hidden className={i <= current ? "bg-primary" : "bg-light"} style={{ position: "absolute", top: 17, right: "calc(50% + 22px)", width: "calc(100% - 44px)", height: 3 }} />
          ) : null}
          <span className={`size-9 rounded-full flex items-center justify-center mx-auto mb-1 ${i <= current ? "bg-primary text-white" : "bg-light text-default"}`}>
            <i className={`ph-duotone ph-${s.icon}`} />
          </span>
          <span className={`text-[11px] ${i === current ? "font-bold text-title" : "text-default"}`}>{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
