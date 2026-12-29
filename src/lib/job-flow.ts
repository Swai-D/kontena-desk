import "server-only";
import { db } from "@/lib/db";

/** Frees a truck once it has no trip left in transit. */
export async function releaseTruck(truckId: string | null) {
  if (!truckId) return;
  const stillBusy = await db.job.count({ where: { truckId, status: "IN_TRANSIT" } });
  if (stillBusy === 0) await db.truck.updateMany({ where: { id: truckId, status: "ON_JOB" }, data: { status: "AVAILABLE" } });
}

/**
 * Starts a trip. Returns an error message, or null on success.
 * `onlyDriverId` limits it to that driver's own job (used by driver logins).
 */
export async function startTrip(jobId: string, onlyDriverId?: string): Promise<string | null> {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job || (onlyDriverId && job.driverId !== onlyDriverId)) return "Job not found.";
  if (job.status !== "ASSIGNED" || !job.truckId || !job.driverId) return "Assign a truck and driver first.";
  const busy = await db.job.findFirst({
    where: { status: "IN_TRANSIT", id: { not: job.id }, OR: [{ truckId: job.truckId }, { driverId: job.driverId }, ...(job.trailerId ? [{ trailerId: job.trailerId }] : [])] },
    include: { truck: true, driver: true, trailer: true },
  });
  if (busy) {
    const who = busy.truckId === job.truckId ? busy.truck?.plateNumber : busy.driverId === job.driverId ? busy.driver?.fullName : busy.trailer?.plateNumber;
    return `${who} is already on ${busy.jobNumber}. Deliver it first.`;
  }
  const res = await db.job.updateMany({ where: { id: job.id, status: "ASSIGNED" }, data: { status: "IN_TRANSIT", startedAt: new Date() } });
  if (res.count === 0) return "This job can no longer be started.";
  await db.truck.update({ where: { id: job.truckId }, data: { status: "ON_JOB" } });
  return null;
}

/** Marks a trip delivered. Returns an error message, or null on success. */
export async function deliverTrip(jobId: string, onlyDriverId?: string): Promise<string | null> {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job || (onlyDriverId && job.driverId !== onlyDriverId)) return "Job not found.";
  const res = await db.job.updateMany({ where: { id: job.id, status: "IN_TRANSIT" }, data: { status: "DELIVERED", deliveredAt: new Date() } });
  if (res.count === 0) return "Only a trip in transit can be marked delivered.";
  await releaseTruck(job.truckId);
  return null;
}
