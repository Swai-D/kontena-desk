"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, jobLabel } from "@/lib/audit";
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
  return { employeeId: user.employeeId, user };
}

const idOf = (formData: FormData) => {
  const parsed = z.string().min(1).safeParse(formData.get("id"));
  if (!parsed.success) flash(PAGE, "error", "Something went wrong.");
  return parsed.data!;
};

export async function startMyTrip(formData: FormData) {
  const { employeeId, user } = await requireDriver();
  const id = idOf(formData);
  const problem = await startTrip(id, employeeId);
  if (problem) flash(PAGE, "error", problem);
  await audit(user, "job.start", "Job", id, `Driver started ${await jobLabel(id)}`);
  flash(PAGE, "ok", "Trip started. Drive safe!");
}

export async function deliverMyTrip(formData: FormData) {
  const { employeeId, user } = await requireDriver();
  const id = idOf(formData);
  const problem = await deliverTrip(id, employeeId);
  if (problem) flash(PAGE, "error", problem);
  await audit(user, "job.deliver", "Job", id, `Driver marked ${await jobLabel(id)} delivered`);
  flash(PAGE, "ok", "Marked as delivered. Thank you!");
}
