import "server-only";
import { db } from "@/lib/db";
import { vehicleShareText } from "@/lib/vehicle-share-text";
import { whatsappShareLink } from "@/lib/whatsapp";

export type VehicleShareResult = { text: string; link: string; complete: boolean };

const include = { truck: true, trailer: true, driver: true } as const;

type JobWithVehicle = NonNullable<Awaited<ReturnType<typeof loadJob>>>;
const loadJob = (id: string) => db.job.findUnique({ where: { id }, include });

function build(job: JobWithVehicle | null, truckPlate: string | null): VehicleShareResult {
  const text = vehicleShareText({
    truckPlate: job?.truck?.plateNumber ?? truckPlate,
    trailerPlate: job?.trailer?.plateNumber ?? null,
    driverName: job?.driver?.fullName ?? null,
    licenceNumber: job?.driver?.licenceNumber ?? null,
    phones: [job?.driver?.phone, job?.driver?.altPhone],
    capacityTons: job?.trailer?.capacityTons ?? null,
  });
  // Complete means the person asking for the gate has the truck, the trailer and a driver to name.
  return { text, link: whatsappShareLink(text), complete: Boolean(job?.truck && job.trailer && job.driver) };
}

/** The vehicle details for one job, or null if the job does not exist. */
export async function vehicleShareForJob(jobId: string): Promise<VehicleShareResult | null> {
  const job = await loadJob(jobId);
  return job ? build(job, null) : null;
}

/** The vehicle details for a truck's current trip (in transit first, then the next assigned one). */
export async function vehicleShareForTruck(truckId: string): Promise<VehicleShareResult | null> {
  const truck = await db.truck.findUnique({ where: { id: truckId }, select: { plateNumber: true } });
  if (!truck) return null;
  const job =
    (await db.job.findFirst({ where: { truckId, status: "IN_TRANSIT" }, include })) ??
    (await db.job.findFirst({ where: { truckId, status: "ASSIGNED" }, orderBy: { scheduledAt: "asc" }, include }));
  return build(job, truck.plateNumber);
}
