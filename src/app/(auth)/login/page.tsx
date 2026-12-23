import { redirect } from "next/navigation";
import { LockRedirect } from "@/components/auth/LockRedirect";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/" } = await searchParams;
  if (await getCurrentUser()) redirect("/");
  if ((await db.user.count()) === 0) redirect("/setup");

  return (
    <>
      <LockRedirect />
      <h1 className="text-xl font-bold text-title mb-1 text-center">Welcome back</h1>
      <p className="text-sm text-default text-center mb-6">Sign in to Kontena Desk</p>
      <LoginForm next={next} />
    </>
  );
}
