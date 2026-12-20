const tones = {
  success: "bg-success-transparent text-success",
  warning: "bg-warning-transparent text-warning",
  danger: "bg-danger-transparent text-danger",
  info: "bg-info-transparent text-info",
  primary: "bg-primary-transparent text-primary",
  gray: "bg-gray-transparent text-default",
} as const;

export type Tone = keyof typeof tones;

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center text-[11px] px-2 py-0.5 rounded ${tones[tone]}`}>
      {children}
    </span>
  );
}

export const jobStatusTone: Record<string, Tone> = {
  PENDING: "gray",
  ASSIGNED: "info",
  IN_TRANSIT: "warning",
  DELIVERED: "success",
  CANCELLED: "danger",
};
