import Link from "next/link";
import type { Checklist } from "@/lib/onboarding";
import { setChecklistHidden } from "@/app/(app)/onboarding-actions";

/** The "Getting started" card at the top of the dashboard. Steps tick themselves from the data. */
export function OnboardingCard({ checklist }: { checklist: Checklist }) {
  const { steps, done, total, percent } = checklist;
  if (!total) return null;
  const all = done === total;
  const next = steps.find((s) => !s.done);

  return (
    <section className="bg-white border border-border-color rounded-md p-4 mb-3" data-testid="onboarding" aria-labelledby="onboarding-title">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
        <div>
          <h2 id="onboarding-title" className="text-base text-title font-semibold mb-0 flex items-center gap-2">
            <i className="ph-duotone ph-rocket-launch text-primary" /> {all ? "You are all set" : "Getting started"}
          </h2>
          <p className="text-xs text-default mb-0 mt-1">
            {all ? "Every step is done. You can hide this list." : `${done} of ${total} done. Each step ticks itself when the work is done. Press Guide to read how.`}
          </p>
        </div>
        <form action={setChecklistHidden}>
          <input type="hidden" name="hidden" value="1" />
          <button type="submit" className="btn-sm bg-white border border-border-color text-gray-900 hover:bg-gray-100" data-testid="onboarding-hide">
            {all ? "Hide" : "Dismiss"}
          </button>
        </form>
      </div>

      <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden mb-3" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${all ? "bg-success" : "bg-primary"}`} style={{ width: `${percent}%` }} />
      </div>

      <ul className="grid gap-1 mb-0 p-0 md:grid-cols-2">
        {steps.map((s) => (
          <li key={s.key} data-step={s.key} data-done={s.done ? "1" : "0"} className="flex items-start gap-2 py-1.5">
            <i className={`ph-duotone ${s.done ? "ph-check-circle text-success" : "ph-circle text-gray-400"} text-lg mt-0.5`} />
            <div className="flex-1 min-w-0">
              <div className={`text-sm ${s.done ? "text-default line-through" : "text-title font-medium"}`}>{s.title}</div>
              {s.done ? null : <div className="text-xs text-default">{s.hint}</div>}
            </div>
            {s.done ? null : (
              <Link href={`/help/${s.guide}`} className="text-xs text-primary hover:underline whitespace-nowrap self-center mr-1" aria-label={`Guide: ${s.title}`}>Guide</Link>
            )}
            {s.done ? null : (
              <Link href={s.href} className={`btn-sm whitespace-nowrap inline-flex items-center gap-1 ${s === next ? "bg-primary border-primary text-white" : "bg-white border border-border-color text-gray-900"}`}>
                Go <i className="ph-duotone ph-arrow-right" />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Small link shown in place of the card after someone dismissed it. */
export function OnboardingShow() {
  return (
    <form action={setChecklistHidden} className="mb-2 text-right">
      <input type="hidden" name="hidden" value="0" />
      <button type="submit" className="text-xs text-primary hover:underline" data-testid="onboarding-show">
        Show the getting-started checklist
      </button>
    </form>
  );
}
