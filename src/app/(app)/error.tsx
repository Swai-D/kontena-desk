"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="bg-white border border-border-color rounded-md p-8 text-center">
      <div className="size-12 rounded-md bg-danger-transparent flex items-center justify-center mx-auto mb-3">
        <i className="ph-duotone ph-warning text-danger text-2xl" />
      </div>
      <h1 className="text-lg font-bold text-title mb-1">This page didn&apos;t load</h1>
      <p className="text-xs text-default mb-3">Try again. If it keeps happening, check your connection or tell the account owner.</p>
      <button type="button" onClick={reset} className="btn-sm bg-primary border border-primary text-white cursor-pointer">Try again</button>
    </div>
  );
}
