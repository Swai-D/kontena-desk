import { redirect } from "next/navigation";
import { LockForm } from "@/components/auth/LockForm";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Locked" };

export default async function LockPage() {
  if (await getCurrentUser()) redirect("/");
  return <LockForm />;
}
