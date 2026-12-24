import "server-only";
import { mapTraccar, traccarBase } from "./traccar-map";
import type { Position } from "./types";

/**
 * Traccar (traccar.org): TRACKING_API_URL is the server address (for example https://server.traccar.org)
 * and TRACKING_API_KEY is an access token made in Traccar under Account > Token.
 * Truck matching: put the device's "Identifier" in the truck's GPS tracker ID, or name the device with the plate number.
 */
async function get(url: string, headers: Record<string, string>) {
  return fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store", signal: AbortSignal.timeout(8000) });
}

export async function fetchFromTraccar(): Promise<Position[]> {
  const raw = process.env.TRACKING_API_URL;
  const token = process.env.TRACKING_API_KEY;
  if (!raw || !token) throw new Error("TRACKING_API_URL and TRACKING_API_KEY must be set.");
  const base = traccarBase(raw);

  // Traccar 6.1 and newer accept the token directly. Older servers need a session made from the token first.
  let headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let [devices, positions] = await Promise.all([get(`${base}/api/devices`, headers), get(`${base}/api/positions`, headers)]);
  if (devices.status === 401 || positions.status === 401) {
    const session = await get(`${base}/api/session?token=${encodeURIComponent(token)}`, {});
    const cookie = session.headers.get("set-cookie")?.split(";")[0];
    if (!session.ok || !cookie) throw new Error("Traccar rejected the access token.");
    headers = { Cookie: cookie };
    [devices, positions] = await Promise.all([get(`${base}/api/devices`, headers), get(`${base}/api/positions`, headers)]);
  }
  if (!devices.ok || !positions.ok) throw new Error(`Traccar answered ${!devices.ok ? devices.status : positions.status}.`);
  return mapTraccar(await devices.json(), await positions.json());
}
