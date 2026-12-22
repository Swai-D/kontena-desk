import "server-only";
import { z } from "zod";
import type { Position } from "./types";

/**
 * THE PLACE TO ADAPT when the GPS company sends their API documentation.
 * Change the request (URL, headers) and `vendorRow` / `toPosition` below.
 * Nothing else in the app needs to know which company is used.
 *
 * Expected for now: GET TRACKING_API_URL with "Authorization: Bearer TRACKING_API_KEY",
 * returning an array (or { data: [...] }) of rows like `vendorRow`.
 */
const vendorRow = z.object({
  deviceId: z.coerce.string().min(1),
  plate: z.string().nullish(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  speed: z.coerce.number().min(0).default(0), // km/h
  heading: z.coerce.number().default(0),
  timestamp: z.string().refine((v) => !Number.isNaN(Date.parse(v))),
});

const toPosition = (r: z.infer<typeof vendorRow>): Position => ({
  deviceId: r.deviceId,
  plate: r.plate ?? undefined,
  lat: r.lat,
  lng: r.lng,
  speedKmh: Math.round(r.speed),
  heading: r.heading,
  recordedAt: new Date(r.timestamp).toISOString(),
});

export async function fetchFromVendor(): Promise<Position[]> {
  const url = process.env.TRACKING_API_URL;
  const key = process.env.TRACKING_API_KEY;
  if (!url || !key) throw new Error("TRACKING_API_URL and TRACKING_API_KEY must be set.");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Tracking provider answered ${res.status}.`);
  const body: unknown = await res.json();
  const rows = Array.isArray(body) ? body : (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) throw new Error("Tracking provider sent an unexpected response.");
  // One bad row (e.g. a device with no GPS fix) must not blank the whole map.
  const good = rows.flatMap((row) => {
    const parsed = vendorRow.safeParse(row);
    return parsed.success ? [toPosition(parsed.data)] : [];
  });
  if (rows.length > 0 && good.length === 0) throw new Error("Tracking data is not in the expected format.");
  return good;
}
