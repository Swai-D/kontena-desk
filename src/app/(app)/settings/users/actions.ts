"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth/constants";
import { hashPassword } from "@/lib/auth/password";
import { requireAccess, revokeUserSessions } from "@/lib/auth/session";

const PAGE = "/settings/users";
const roles = ["OWNER", "MANAGER", "DISPATCHER", "ACCOUNTANT", "STORE_KEEPER", "DRIVER"] as const;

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
  const me = await requireOwner();
  const parsed = z
    .object({ name: z.string().trim().min(2, "Enter a name."), email, role: z.enum(roles), password, employeeId: z.string().optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) done("error", parsed.error.issues[0].message);

  // A driver login must belong to one active driver who doesn't have a login yet.
  let employeeId: string | undefined;
  if (parsed.data.role === "DRIVER") {
    if (!parsed.data.employeeId) done("error", "Pick which driver this login is for.");
    const driver = await db.employee.findFirst({
      where: { id: parsed.data.employeeId, role: "DRIVER", status: "ACTIVE", user: null },
    });
    if (!driver) done("error", "That driver doesn't exist, is not active, or already has a login.");
    employeeId = driver.id;
  }

  if (await db.user.findUnique({ where: { email: parsed.data.email } })) {
    done("error", "A user with that email already exists.");
  }
  const created = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      employeeId,
      passwordHash: await hashPassword(parsed.data.password),
    },
  });
  await audit(me, "user.create", "User", created.id, `Added user ${created.name} (${created.email}) as ${created.role.toLowerCase().replace("_", " ")}`);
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
  if (parsed.data.role === "DRIVER" && target.role !== "DRIVER") {
    done("error", "Driver logins are created with “Add a user”, so they can be linked to a driver.");
  }
  // Leaving the driver role also unlinks the driver record.
  await db.user.update({
    where: { id: target.id },
    data: { role: parsed.data.role, ...(parsed.data.role !== "DRIVER" ? { employeeId: null } : {}) },
  });
  await audit(me, "user.role", "User", target.id, `Changed ${target.name} from ${target.role.toLowerCase().replace("_", " ")} to ${parsed.data.role.toLowerCase().replace("_", " ")}`);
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
  await audit(me, "user.active", "User", target.id, `${active ? "Re-activated" : "Deactivated"} ${target.name}`);
  done("ok", `${target.name} was ${active ? "re-activated" : "deactivated and signed out"}.`);
}

export async function resetPassword(formData: FormData): Promise<void> {
  const me = await requireOwner();
  const parsed = z.object({ id: z.string(), password }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) done("error", parsed.error.issues[0].message);

  const target = await db.user.findUnique({ where: { id: parsed.data.id } });
  if (!target) done("error", "User not found.");
  await db.user.update({ where: { id: target.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  await revokeUserSessions(target.id);
  await audit(me, "auth.reset_password", "User", target.id, `Set a new password for ${target.name}`);
  done("ok", `New password set for ${target.name}. They were signed out everywhere.`);
}
