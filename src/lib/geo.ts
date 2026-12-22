export type LatLng = [number, number];

export function isValidLatLng(value: readonly number[]): value is LatLng {
  return value.length === 2
    && Number.isFinite(value[0])
    && Number.isFinite(value[1])
    && Math.abs(value[0]) <= 90
    && Math.abs(value[1]) <= 180;
}

/** A point only when both halves are recorded. */
export const point = (p: { latitude: number | null; longitude: number | null }): LatLng | null => {
  if (p.latitude === null || p.longitude === null) return null;
  const coordinates = [p.latitude, p.longitude];
  return isValidLatLng(coordinates) ? coordinates : null;
};

/** Reads "-6.8327, 39.2925" as copied from Google Maps. Returns null if it is not that. */
export function parseCoordinates(value: string): LatLng | null {
  const m = value.trim().match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
  if (!m) return null;
  const [lat, lng] = [Number(m[1]), Number(m[2])];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

export const formatCoordinates = (p: LatLng | null) => (p ? `${p[0]}, ${p[1]}` : "");
