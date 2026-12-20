import { redirect } from "next/navigation";
import { SetupForm } from "@/components/auth/SetupForm";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up" };

export default async function SetupPage() {
  // This page only exists until the first account is created.
  if ((await db.user.count()) > 0) redirect("/login");

  return (
    <>
      <h1 className="text-xl font-bold text-title mb-1 text-center">Set up Kontena Desk</h1>
      <p className="text-sm text-default text-center mb-6">Create the owner account. You can add the rest of the team afterwards.</p>
      <SetupForm />
    </>
  );
}
