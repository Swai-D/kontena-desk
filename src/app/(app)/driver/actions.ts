"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { flash } from "@/lib/flash";
import { deliverTrip, startTrip } from "@/lib/job-flow";

const PAGE = "/driver";

/** A driver login may only act on its own linked driver's jobs. */
async function requireDriver() {
  const user = await requireUser();
  if (user.role !== "DRIVER" || !user.employeeId) redirect("/forbidden");
  // A driver who has left the company can no longer act, even with a valid login.
  const driver = await db.employee.findUnique({ where: { id: user.employeeId }, select: { status: true } });
  if (driver?.status !== "ACTIVE") redirect("/forbidden");
  return user.employeeId;
}

const idOf = (formData: FormData) => {
  const parsed = z.string().min(1).safeParse(formData.get("id"));
  if (!parsed.success) flash(PAGE, "error", "Something went wrong.");
  return parsed.data!;
};

export async function startMyTrip(formData: FormData) {
  const driverId = await requireDriver();
  const problem = await startTrip(idOf(formData), driverId);
  if (problem) flash(PAGE, "error", problem);
  flash(PAGE, "ok", "Trip started. Drive safe!");
}

export async function deliverMyTrip(formData: FormData) {
  const driverId = await requireDriver();
  const problem = await deliverTrip(idOf(formData), driverId);
  if (problem) flash(PAGE, "error", problem);
  flash(PAGE, "ok", "Marked as delivered. Thank you!");
}
