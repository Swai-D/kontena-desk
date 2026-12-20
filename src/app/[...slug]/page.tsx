import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/ui/ComingSoon";
import { findNavLabel } from "@/lib/nav";

// Every sidebar entry that has no real page yet lands here.
export default async function ModulePlaceholder({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const label = findNavLabel("/" + slug.join("/"));
  if (!label) notFound();
  return <ComingSoon title={label} />;
}
