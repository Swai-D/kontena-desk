import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth/session";
import { ComingSoon } from "@/components/ui/ComingSoon";
import { findNavLabel } from "@/lib/nav";

// Every sidebar entry that has no real page yet lands here.
export default async function ModulePlaceholder({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const pathname = "/" + slug.join("/");
  const label = findNavLabel(pathname);
  if (!label) notFound();
  await requireAccess(pathname);
  return <ComingSoon title={label} />;
}
