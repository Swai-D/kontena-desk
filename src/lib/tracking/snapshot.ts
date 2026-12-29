import "server-only";
import { db } from "@/lib/db";
import { startOfDay } from "@/lib/format";
import { point } from "@/lib/geo";
import { demoPositions } from "./demo-provider";
import { fetchFromVendor } from "./http-provider";
import { fetchFromTraccar } from "./traccar-provider";
import type { Position, TrackingSnapshot } from "./types";

/**
 * TRACKING_PROVIDER: "traccar" (Traccar server), "http" (any other GPS company), "demo" (invented) or "off".
 * Left empty it is "demo" in development and "off" in production, so invented
 * positions never appear on a live system by accident.
 */
function provider(): "http" | "traccar" | "demo" | "off" {
  const v = process.env.TRACKING_PROVIDER;
  if (v === "http" || v === "traccar" || v === "demo" || v === "off") return v;
  return process.env.NODE_ENV === "production" ? "off" : "demo";
}

// Many open browsers must not mean many calls to the GPS company.
const CACHE_MS = 10_000;
let cached: { at: number; kind: "http" | "traccar"; result: Promise<Position[]> } | null = null;

function vendorPositions(kind: "http" | "traccar") {
  if (!cached || cached.kind !== kind || Date.now() - cached.at > CACHE_MS) cached = { at: Date.now(), kind, result: kind === "traccar" ? fetchFromTraccar() : fetchFromVendor() };
  return cached.result;
}

const key = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export async function trackingSnapshot(): Promise<TrackingSnapshot> {
  const trucks = await db.truck.findMany({
    where: { status: { not: "INACTIVE" } },
    orderBy: { plateNumber: "asc" },
    include: {
      jobs: {
        where: { OR: [{ status: { in: ["IN_TRANSIT", "ASSIGNED"] } }, { scheduledAt: { gte: startOfDay() }, status: "DELIVERED" }] },
        orderBy: { scheduledAt: "asc" },
        include: { pickup: true, dropoff: true, customer: true, driver: true, trailer: { select: { plateNumber: true } } },
      },
    },
  });

  const mode = provider();
  let positions: Position[] = [];
  let error: string | null = null;
  try {
    if (mode === "demo") {
      positions = demoPositions(
        trucks.map((t) => {
          // A demo truck with a trip drives between that trip's two places.
          const job = t.jobs.find((j) => j.status === "IN_TRANSIT");
          const from = job && point(job.pickup);
          const to = job && point(job.dropoff);
          return { ...t, route: from && to ? [from, to] : null };
        }),
      );
    }
    if (mode === "http" || mode === "traccar") positions = await vendorPositions(mode);
  } catch (e) {
    console.error("Tracking:", e);
    error = "Could not get positions from the GPS provider. Trying again shortly.";
  }

  // Match on the tracker ID when the truck has one, otherwise on the plate number.
  const byDevice = new Map(positions.map((p) => [p.deviceId, p]));
  const byPlate = new Map(positions.filter((p) => p.plate).map((p) => [key(p.plate!), p]));
  const limit = Number(process.env.TRACKING_SPEED_LIMIT_KMH);

  return {
    source: mode === "http" || mode === "traccar" ? "live" : mode,
    error,
    speedLimitKmh: limit > 0 ? limit : 80,
    fetchedAt: new Date().toISOString(),
    trucks: trucks.map((t) => {
      const current = t.jobs.find((j) => j.status === "IN_TRANSIT") ?? t.jobs.find((j) => j.status === "ASSIGNED");
      const driver = current?.driver;
      return {
        id: t.id,
        plate: t.plateNumber,
        model: [t.make, t.model].filter(Boolean).join(" "),
        status: t.status,
        driver: driver ? { name: driver.fullName, phone: driver.phone } : null,
        trailer: current?.trailer?.plateNumber ?? null,
        position: (t.trackerId ? byDevice.get(t.trackerId) : byPlate.get(key(t.plateNumber))) ?? null,
        jobs: t.jobs.map((j) => ({
          id: j.id,
          jobNumber: j.jobNumber,
          status: j.status,
          pickup: j.pickup.name,
          dropoff: j.dropoff.name,
          pickupAt: point(j.pickup),
          dropoffAt: point(j.dropoff),
          customer: j.customer.name,
          size: j.containerSize === "FT20" ? "20ft" : "40ft",
          scheduledAt: j.scheduledAt.toISOString(),
          startedAt: j.startedAt?.toISOString() ?? null,
          deliveredAt: j.deliveredAt?.toISOString() ?? null,
        })),
      };
    }),
  };
}
