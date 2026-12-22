"use client";

import type { MapsConfig } from "@/lib/maps-config";
import { GoogleMap } from "./GoogleMap";
import { OpenMap } from "./OpenMap";
import type { MapProps } from "./types";

export function TripMap({ config, ...props }: MapProps & { config: MapsConfig }) {
  return config.googleKey ? (
    <GoogleMap {...props} apiKey={config.googleKey} mapId={config.googleMapId} />
  ) : (
    <OpenMap {...props} tileUrl={config.tileUrl} />
  );
}
