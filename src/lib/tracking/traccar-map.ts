import { z } from "zod";
import type { Position } from "./types";

/**
 * Turns Traccar's /api/devices and /api/positions answers into our own Position shape.
 * Plain code with no server-only imports so it can be unit tested.
 * Traccar reports speed in knots; the app uses km/h.
 */
const KNOT_TO_KMH = 1.852;

const device = z.object({
  id: z.coerce.number(),
  name: z.string().nullish(),
  uniqueId: z.coerce.string().min(1),
  disabled: z.boolean().nullish(),
});
const position = z.object({
  deviceId: z.coerce.number(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  speed: z.coerce.number().min(0).nullish(),
  course: z.coerce.number().nullish(),
  fixTime: z.string().nullish(),
  deviceTime: z.string().nullish(),
});

/** The server address without a trailing slash or a trailing /api. */
export function traccarBase(url: string): string {
  return url.trim().replace(/\/+$/, "").replace(/\/api$/i, "");
}

export function mapTraccar(devices: unknown, positions: unknown): Position[] {
  if (!Array.isArray(devices) || !Array.isArray(positions)) throw new Error("Traccar sent an unexpected response.");
  const byId = new Map<number, z.infer<typeof device>>();
  for (const d of devices) {
    const p = device.safeParse(d);
    if (p.success && !p.data.disabled) byId.set(p.data.id, p.data);
  }
  const out: Position[] = [];
  for (const row of positions) {
    const p = position.safeParse(row);
    if (!p.success) continue; // one bad reading must not blank the whole map
    const d = byId.get(p.data.deviceId);
    const time = p.data.fixTime ?? p.data.deviceTime;
    if (!d || !time || Number.isNaN(Date.parse(time))) continue;
    // A tracker with no GPS fix yet often reports 0,0 in the Atlantic Ocean; that is not a location.
    if (p.data.latitude === 0 && p.data.longitude === 0) continue;
    out.push({
      deviceId: d.uniqueId,
      plate: d.name ?? undefined,
      lat: p.data.latitude,
      lng: p.data.longitude,
      speedKmh: Math.round((p.data.speed ?? 0) * KNOT_TO_KMH),
      heading: p.data.course ?? 0,
      recordedAt: new Date(time).toISOString(),
    });
  }
  if (positions.length > 0 && out.length === 0) throw new Error("Traccar data did not match any device.");
  return out;
}
