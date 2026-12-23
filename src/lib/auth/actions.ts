"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { PASSWORD_MAX, PASSWORD_MIN } from "./constants";
import { hashPassword, verifyPassword } from "./password";
import { clearFailures, isLimited, recordFailure } from "./rate-limit";
import { createSession, destroySession, getCurrentUser, revokeUserSessions } from "./session";

// `values` hands the non-secret fields back so React's post-submit form reset doesn't wipe them.
export type FormState = { error?: string; values?: Record<string, string> };

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const password = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Password must be at most ${PASSWORD_MAX} characters.`);

/** Only allow redirects to paths inside this app. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsedEmail = email.safeParse(formData.get("email"));
  const pass = String(formData.get("password") ?? "");
  const typedEmail = String(formData.get("email") ?? "");
  const keep = { email: typedEmail };
  if (!parsedEmail.success || !pass) return { error: "Enter your email and password.", values: keep };

  // Limit guessing per email + address. Behind Railway's proxy the last X-Forwarded-For entry is the one
  // the proxy added (the first can be forged by the client).
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",");
  const ip = forwarded?.[forwarded.length - 1]?.trim() || "unknown";
  const key = `${parsedEmail.data}|${ip}`;
  if (isLimited(key)) return { error: "Too many failed attempts. Try again in 15 minutes.", values: keep };

  const user = await db.user.findUnique({ where: { email: parsedEmail.data } });
  const valid = await verifyPassword(pass, user?.passwordHash);
  if (!user || !valid || !user.isActive) {
    recordFailure(key);
    await audit(user && user.isActive ? { id: user.id, name: user.name } : null, "auth.login_failed", "User", user?.id ?? null, `Failed sign-in for ${parsedEmail.data}${user && !user.isActive ? " (deactivated account)" : ""}`);
    return { error: "Wrong email or password.", values: keep };
  }

  clearFailures(key);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  await audit(user, "auth.login", "User", user.id, `${user.name} signed in`);
  redirect(safeNext(formData.get("next")));
}

export async function setupOwner(_prev: FormState, formData: FormData): Promise<FormState> {
  // Setup only exists until the first account is created.
  if ((await db.user.count()) > 0) redirect("/login");

  const parsed = z
    .object({
      name: z.string().trim().min(2, "Enter your name."),
      email,
      password,
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { message: "The two passwords don't match.", path: ["confirm"] })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
      values: { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? "") },
    };
  }

  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      role: "OWNER",
      lastLoginAt: new Date(),
    },
  });
  await createSession(user.id);
  await audit(user, "auth.setup", "User", user.id, `Created the first owner account (${user.email})`);
  redirect("/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export type ProfileState = { error?: string; ok?: boolean };

/** A signed-in user can update their own display name and sign-in email. */
export async function updateProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const current = await getCurrentUser();
  if (!current) redirect("/login");

  const parsed = z
    .object({
      name: z.string().trim().min(2, "Enter your name.").max(80, "Name is too long."),
      email,
    })
    .safeParse({ name: formData.get("name"), email: formData.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const before = await db.user.findUnique({ where: { id: current.id }, select: { name: true, email: true } });
  if (!before) redirect("/login");
  if (before.name === parsed.data.name && before.email === parsed.data.email) return { ok: true };

  const taken = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } });
  if (taken && taken.id !== current.id) return { error: "That email address is already in use." };

  try {
    const updated = await db.user.update({
      where: { id: current.id },
      data: parsed.data,
      select: { name: true, email: true },
    });
    const changes: string[] = [];
    if (before.name !== updated.name) changes.push(`name to ${updated.name}`);
    if (before.email !== updated.email) changes.push(`sign-in email to ${updated.email}`);
    await audit(current, "auth.update_profile", "User", current.id, `Updated own profile: ${changes.join(", ")}`);
    revalidatePath("/", "layout");
    revalidatePath("/settings/account");
    return { ok: true };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { error: "That email address is already in use." };
    }
    throw error;
  }
}

export type PasswordState = { error?: string; ok?: boolean };

export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const current = await getCurrentUser();
  if (!current) redirect("/login");

  const parsed = z
    .object({ currentPassword: z.string().min(1, "Enter your current password."), password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "The two new passwords don't match.", path: ["confirm"] })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const user = await db.user.findUnique({ where: { id: current.id } });
  if (!(await verifyPassword(parsed.data.currentPassword, user?.passwordHash))) {
    return { error: "Your current password is wrong." };
  }

  await db.user.update({ where: { id: current.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  // Sign out everywhere else, then keep this browser signed in with a fresh session.
  await revokeUserSessions(current.id);
  await createSession(current.id);
  await audit(current, "auth.change_password", "User", current.id, `${current.name} changed their own password`);
  return { ok: true };
}
