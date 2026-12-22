"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect } from "react";

function Toast({ kind, text }: { kind: "ok" | "error"; text: string }) {
  const router = useRouter();
  const ok = kind === "ok";

  const close = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete(kind);
    router.replace(url.pathname + url.search, { scroll: false });
  }, [kind, router]);

  // Success fades on its own; errors stay until read.
  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(close, 5000);
    return () => clearTimeout(t);
  }, [ok, text, close]);

  return (
    <div role={ok ? "status" : "alert"} className="flex items-start gap-3 bg-white border border-border-color shadow-sm rounded-md p-3">
      <span className={`size-8 shrink-0 rounded-lg flex items-center justify-center ${ok ? "bg-success-transparent text-success" : "bg-danger-transparent text-danger"}`}>
        <i className={`ph-duotone ph-${ok ? "check-circle" : "warning-circle"} text-[18px]`} />
      </span>
      <div className="flex-1">
        <p className="text-sm font-bold text-title mb-0">{ok ? "Success" : "Something went wrong"}</p>
        <p className="text-sm mb-0">{text}</p>
      </div>
      <button type="button" onClick={close} aria-label="Close" className="bg-transparent border-0 p-0 cursor-pointer">
        <i className="ph ph-x" />
      </button>
    </div>
  );
}

export function FlashMessage({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <div className="fixed z-[90] space-y-2" style={{ top: 76, right: 16, width: "min(360px, calc(100vw - 32px))" }}>
      {ok ? <Toast kind="ok" text={ok} /> : null}
      {error ? <Toast kind="error" text={error} /> : null}
    </div>
  );
}
