"use client";

import { useState } from "react";
import type { MapsConfig } from "@/lib/maps-config";
import { TripMap } from "./TripMap";
import type { MapTrip, RouteInfo } from "./types";

export const routeSummary = (r: RouteInfo | null) => {
  if (!r) return null;
  if (r.straight) return "Straight line shown; no road route available.";
  const time = r.minutes === null ? null : r.minutes < 60 ? `${r.minutes} min` : `${Math.floor(r.minutes / 60)}h ${r.minutes % 60}m`;
  return [r.km === null ? null : `${r.km.toFixed(1)} km`, time ? `about ${time} by road` : null].filter(Boolean).join(" · ");
};

export function JobMap({ config, trip }: { config: MapsConfig; trip: MapTrip }) {
  const [route, setRoute] = useState<RouteInfo | null>(null);
  return (
    <>
      <div className="track-jobmap">
        <TripMap config={config} trucks={[]} selectedId={null} trail={[]} trip={trip} onRoute={setRoute} />
      </div>
      <p className="truck-hint mt-2">A: {trip.pickup.name} · B: {trip.dropoff.name}{route ? ` · ${routeSummary(route)}` : ""}</p>
    </>
  );
}
