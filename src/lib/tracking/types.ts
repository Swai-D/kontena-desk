/** One reading from a GPS tracker, in our own shape whatever the provider sends. */
export type Position = {
  deviceId: string;
  plate?: string;
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number; // degrees, 0 = north
  recordedAt: string; // ISO time
  trail?: [number, number][]; // recent path, if the provider has it
};

export type TrackedJob = {
  id: string;
  jobNumber: string;
  status: string;
  pickup: string;
  dropoff: string;
  pickupAt: [number, number] | null;
  dropoffAt: [number, number] | null;
  customer: string;
  size: string;
  scheduledAt: string;
  startedAt: string | null;
  deliveredAt: string | null;
};

export type TrackedTruck = {
  id: string;
  plate: string;
  model: string;
  status: string;
  driver: { name: string; phone: string | null } | null;
  trailer: string | null; // plate of the trailer on the current trip
  position: Position | null;
  jobs: TrackedJob[];
};

export type TrackingSnapshot = {
  source: "demo" | "live" | "off";
  error: string | null;
  speedLimitKmh: number;
  fetchedAt: string;
  trucks: TrackedTruck[];
};

/** A reading older than this means the tracker has gone quiet. */
export const STALE_MINUTES = 10;
