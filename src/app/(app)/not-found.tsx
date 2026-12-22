import Link from "next/link";

export default function NotFound() {
  return (
    <div className="bg-white border border-border-color rounded-md p-8 text-center">
      <div className="size-12 rounded-md bg-primary-transparent flex items-center justify-center mx-auto mb-3">
        <i className="ph-duotone ph-magnifying-glass text-primary text-2xl" />
      </div>
      <h1 className="text-lg font-bold text-title mb-1">We couldn&apos;t find that</h1>
      <p className="text-xs text-default mb-3">It may have been removed, or the link is wrong.</p>
      <Link href="/" className="btn-sm bg-primary border border-primary text-white inline-flex items-center">Back to dashboard</Link>
    </div>
  );
}
