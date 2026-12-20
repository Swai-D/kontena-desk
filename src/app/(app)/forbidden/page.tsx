import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata = { title: "Not allowed" };

export default function ForbiddenPage() {
  return (
    <>
      <PageHeader title="You don't have access to this page" />
      <div className="bg-white border border-border-color rounded-md p-8 text-center">
        <div className="size-12 rounded-md bg-danger-transparent flex items-center justify-center mx-auto mb-3">
          <i className="ph-duotone ph-lock-key text-danger text-2xl" />
        </div>
        <p className="text-xs text-default mb-3">Your role can&apos;t open this part of the system. Ask the owner if you need it.</p>
        <Link href="/" className="btn-sm bg-primary border border-primary text-white inline-flex items-center gap-1">
          Back to dashboard
        </Link>
      </div>
    </>
  );
}
