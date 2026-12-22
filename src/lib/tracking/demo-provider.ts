import "server-only";
import { isValidLatLng } from "@/lib/geo";
import type { Position } from "./types";

/** INVENTED movement around Dar es Salaam, so the page can be tried before a GPS company is connected. */
const routes: [number, number][][] = [
  [[-6.8327, 39.2925], [-6.8485, 39.2822], [-6.8553, 39.2604], [-6.8437, 39.2397], [-6.8186, 39.2221], [-6.7906, 39.2101]],
  [[-6.8327, 39.2925], [-6.8441, 39.2753], [-6.8385, 39.2556], [-6.8377, 39.2361], [-6.8522, 39.2101], [-6.8781, 39.1612]],
  [[-6.7906, 39.2101], [-6.7712, 39.2302], [-6.7521, 39.2247], [-6.7372, 39.2201]],
];

const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot((b[0] - a[0]) * 111_320, (b[1] - a[1]) * 111_320 * Math.cos((a[0] * Math.PI) / 180));

/** Where a truck driving back and forth along a route is after `distance` metres. */
function along(route: [number, number][], distance: number) {
  const path = route.filter(isValidLatLng).filter((p, i, points) => i === 0 || metres(points[i - 1], p) > 0);
  if (path.length < 2) return { point: path[0] ?? [-6.82, 39.25] as [number, number], heading: 0 };
  const legs = path.slice(1).map((p, i) => metres(path[i], p));
  const total = legs.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(total) || total <= 0) return { point: path[0], heading: 0 };
  let d = distance % (total * 2);
  const back = d > total;
  if (back) d = total * 2 - d;
  let i = 0;
  while (i < legs.length - 1 && d > legs[i]) d -= legs[i++];
  const [from, to] = [path[i], path[i + 1]];
  const f = Math.min(1, d / legs[i]);
  const point: [number, number] = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
  const bearing = (Math.atan2((to[1] - from[1]) * Math.cos((from[0] * Math.PI) / 180), to[0] - from[0]) * 180) / Math.PI;
  return { point, heading: (bearing + (back ? 180 : 0) + 360) % 360 };
}

export function demoPositions(trucks: { id: string; plateNumber: string; trackerId: string | null; status: string; route: [number, number][] | null }[]): Position[] {
  const now = Date.now();
  return trucks.map((t, n) => {
    const route = t.route ?? routes[n % routes.length];
    const moving = t.status === "ON_JOB" || t.status === "AVAILABLE";
    const speed = moving ? 34 + ((n * 17) % 55) : 0; // some exceed the limit, to show the warning
    const at = (ms: number) => along(route, Math.max(0, n * 2300 + (speed / 3.6) * (ms / 1000)));
    const { point, heading } = at(moving ? now % 86_400_000 : 0);
    return {
      deviceId: t.trackerId ?? t.id,
      plate: t.plateNumber,
      lat: point[0],
      lng: point[1],
      speedKmh: speed,
      heading,
      recordedAt: new Date(now).toISOString(),
      trail: moving ? Array.from({ length: 30 }, (_, i) => at((now % 86_400_000) - (29 - i) * 10_000).point) : [],
    };
  });
}
