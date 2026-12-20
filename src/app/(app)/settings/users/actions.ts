"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth/constants";
import { hashPassword } from "@/lib/auth/password";
import { requireAccess, revokeUserSessions } from "@/lib/auth/session";

const PAGE = "/settings/users";
const roles = ["OWNER", "MANAGER", "DISPATCHER", "ACCOUNTANT", "STORE_KEEPER"] as const;

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const password = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Password must be at most ${PASSWORD_MAX} characters.`);

function done(kind: "ok" | "error", message: string): never {
  revalidatePath(PAGE);
  redirect(`${PAGE}?${kind}=${encodeURIComponent(message)}`);
}

/** Every action re-checks on the server that the caller really is an owner. */
async function requireOwner() {
  const user = await requireAccess(PAGE);
  if (user.role !== "OWNER") redirect("/forbidden");
  return user;
}

async function otherActiveOwners(excludingId: string): Promise<number> {
  return db.user.count({ where: { role: "OWNER", isActive: true, id: { not: excludingId } } });
}

export async function createUser(formData: FormData): Promise<void> {
  await requireOwner();
  const parsed = z
    .object({ name: z.string().trim().min(2, "Enter a name."), email, role: z.enum(roles), password })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) done("error", parsed.error.issues[0].message);

  if (await db.user.findUnique({ where: { email: parsed.data.email } })) {
    done("error", "A user with that email already exists.");
  }
  await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      passwordHash: await hashPassword(parsed.data.password),
    },
  });
  done("ok", `${parsed.data.name} was added.`);
}

export async function changeRole(formData: FormData): Promise<void> {
  const me = await requireOwner();
  const parsed = z.object({ id: z.string(), role: z.enum(roles) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) done("error", "Pick a role.");

  const target = await db.user.findUnique({ where: { id: parsed.data.id } });
  if (!target) done("error", "User not found.");
  if (target.role === "OWNER" && parsed.data.role !== "OWNER") {
    if (target.id === me.id) done("error", "You can't take the owner role away from yourself.");
    if ((await otherActiveOwners(target.id)) === 0) done("error", "There must always be at least one active owner.");
  }
  await db.user.update({ where: { id: target.id }, data: { role: parsed.data.role } });
  done("ok", `${target.name} is now ${parsed.data.role.toLowerCase().replace("_", " ")}.`);
}

export async function setActive(formData: FormData): Promise<void> {
  const me = await requireOwner();
  const parsed = z.object({ id: z.string(), active: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) done("error", "Something went wrong.");

  const target = await db.user.findUnique({ where: { id: parsed.data.id } });
  if (!target) done("error", "User not found.");
  const active = parsed.data.active === "true";
  if (!active) {
    if (target.id === me.id) done("error", "You can't deactivate yourself.");
    if (target.role === "OWNER" && (await otherActiveOwners(target.id)) === 0) {
      done("error", "There must always be at least one active owner.");
    }
  }
  await db.user.update({ where: { id: target.id }, data: { isActive: active } });
  if (!active) await revokeUserSessions(target.id);
  done("ok", `${target.name} was ${active ? "re-activated" : "deactivated and signed out"}.`);
}

export async function resetPassword(formData: FormData): Promise<void> {
  await requireOwner();
  const parsed = z.object({ id: z.string(), password }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) done("error", parsed.error.issues[0].message);

  const target = await db.user.findUnique({ where: { id: parsed.data.id } });
  if (!target) done("error", "User not found.");
  await db.user.update({ where: { id: target.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  await revokeUserSessions(target.id);
  done("ok", `New password set for ${target.name}. They were signed out everywhere.`);
}
