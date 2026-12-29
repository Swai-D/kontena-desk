"use server";

import { requireAccess } from "@/lib/auth/session";
import { vehicleShareForTruck, type VehicleShareResult } from "@/lib/vehicle-share";

/** The share message for a truck's current trip. Only people who may open Live Tracking can ask for it. */
export async function shareTruck(truckId: string): Promise<VehicleShareResult | null> {
  await requireAccess("/tracking");
  if (typeof truckId !== "string" || truckId.length === 0 || truckId.length > 40) return null;
  return vehicleShareForTruck(truckId);
}
