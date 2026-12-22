"use client";

import { useState } from "react";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  title: string;
  message: string;
  /** false = submit straight away (e.g. re-activate) */
  ask?: boolean;
};

/** Submit button that opens the template's confirmation pop-up first. Use inside a <form>. */
export function ConfirmButton({ title, message, ask = true, children, ...props }: Props) {
  const [open, setOpen] = useState(false);
  if (!ask) return <button {...props} type="submit">{children}</button>;
  return (
    <>
      <button {...props} type="button" onClick={() => setOpen(true)}>{children}</button>
      {open ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[80] flex items-center justify-center p-3"
          style={{ background: "rgba(0,0,0,.45)" }}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          <div className="flex flex-col w-full bg-white border shadow-sm rounded-md border-border-color p-6 text-center whitespace-normal" style={{ maxWidth: 320 }}>
            <div className="bg-danger-transparent size-10 rounded-lg flex items-center justify-center mx-auto">
              <i className="ph-duotone ph-warning text-danger text-[20px]" />
            </div>
            <div className="my-5">
              <p className="text-base font-bold text-title mb-1">{title}</p>
              <p className="mb-0 text-sm">{message}</p>
            </div>
            <div className="flex flex-col gap-2">
              <button type="submit" onClick={() => setTimeout(() => setOpen(false))} className="btn-sm w-full bg-danger text-white border border-danger cursor-pointer">Yes, continue</button>
              <button type="button" autoFocus onClick={() => setOpen(false)} className="btn-sm w-full bg-white border border-border-color text-gray-900 cursor-pointer">Go back</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
