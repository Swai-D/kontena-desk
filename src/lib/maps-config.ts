import "server-only";

/**
 * With GOOGLE_MAPS_API_KEY set the app draws Google maps and road routes;
 * without it, OpenStreetMap with straight lines. The Google key is visible in
 * the browser by design, so restrict it to your own domain in Google Cloud.
 */
export const mapsConfig = () => ({
  googleKey: process.env.GOOGLE_MAPS_API_KEY || null,
  googleMapId: process.env.GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID",
  tileUrl: process.env.TRACKING_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
});

export type MapsConfig = ReturnType<typeof mapsConfig>;
