import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import type { UserRole } from "@/generated/prisma/client";
import { idleLockMs, serverIdleLimitMs } from "./idle";
import { can, canAccess, type Capability } from "./permissions";

export const SESSION_COOKIE = "kd_session";
const SESSION_DAYS = 14;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  // Tidy up this user's expired sessions while we're here.
  await db.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Heartbeat from the browser: the person is still here. Returns false when there is no live session. */
export async function touchSession(): Promise<boolean> {
  if (!(await getCurrentUser())) return false;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await db.session.updateMany({ where: { tokenHash: hashToken(token) }, data: { lastActivityAt: new Date() } });
  return true;
}

export type CurrentUser = { id: string; name: string; email: string; role: UserRole; employeeId: string | null };

/** The signed-in user, or null. Checked against the database on every request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true, employeeId: true } } },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;
  // Idle too long: the session ends, even if the browser never got to lock itself (closed laptop, sleeping tab).
  if (Date.now() - session.lastActivityAt.getTime() > serverIdleLimitMs(idleLockMs())) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  const { id, name, email, role, employeeId } = session.user;
  return { id, name, email, role, employeeId };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Use at the top of a page: signs in if needed, shows "not allowed" if the role can't open it. */
export async function requireAccess(pathname: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canAccess(user.role, pathname)) redirect("/forbidden");
  return user;
}

/** For server actions: the caller must be signed in and hold this capability. */
export async function requireCapability(capability: Capability): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, capability)) redirect("/forbidden");
  return user;
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}
