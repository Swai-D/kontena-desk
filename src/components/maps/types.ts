import type { LatLng } from "@/lib/geo";

export type MapTruck = { id: string; plate: string; lat: number; lng: number; heading: number; state: string };
export type MapTrip = { key: string; pickup: { name: string; at: LatLng }; dropoff: { name: string; at: LatLng } };
export type RouteInfo = { key: string; km: number | null; minutes: number | null; straight: boolean };

export type MapProps = {
  trucks: MapTruck[];
  selectedId: string | null;
  trail: LatLng[];
  trip: MapTrip | null;
  onSelect?: (id: string) => void;
  onRoute?: (info: RouteInfo) => void;
};

/** Markup for a truck marker, shared by both map libraries. */
export const truckPin = (t: MapTruck, selected: boolean) =>
  `<span class="track-pin is-${t.state}${selected ? " is-selected" : ""}"><i class="ph-fill ph-navigation-arrow" style="transform:rotate(${Math.round(t.heading) - 45}deg)"></i></span>`;
