/// <reference types="google.maps" />
"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/geo";
import { loadGoogleMaps } from "./load-google";
import { truckPin, type MapProps } from "./types";

type Road = { path: google.maps.LatLngLiteral[]; km: number | null; minutes: number | null };

// Route requests are billed by Google, so each pickup/drop-off pair is asked for once per visit.
const roads = new Map<string, Promise<Road>>();

function roadRoute(from: LatLng, to: LatLng): Promise<Road> {
  const key = `${from}|${to}`;
  let found = roads.get(key);
  if (!found) {
    found = (async () => {
      const { Route } = (await google.maps.importLibrary("routes")) as google.maps.RoutesLibrary;
      const { routes } = await Route.computeRoutes({
        origin: { lat: from[0], lng: from[1] },
        destination: { lat: to[0], lng: to[1] },
        travelMode: "DRIVING",
        fields: ["path", "distanceMeters", "durationMillis"],
      });
      const route = routes?.[0];
      if (!route?.path?.length) throw new Error("No route found.");
      return {
        path: route.path.map((p) => ({ lat: p.lat, lng: p.lng })),
        km: route.distanceMeters ? route.distanceMeters / 1000 : null,
        minutes: route.durationMillis ? Math.round(route.durationMillis / 60_000) : null,
      };
    })();
    roads.set(key, found);
    found.catch(() => roads.delete(key));
  }
  return found;
}

type Marker = google.maps.marker.AdvancedMarkerElement;
type Ctx = {
  map: google.maps.Map;
  Marker: typeof google.maps.marker.AdvancedMarkerElement;
  markers: Map<string, Marker>;
  trail: google.maps.Polyline;
  road: google.maps.Polyline;
};

// Google's markers are updated by assigning to them; done out here, away from React's state rules.
const update = (marker: Marker, changes: google.maps.marker.AdvancedMarkerElementOptions) => Object.assign(marker, changes);

const element = (html: string) => {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div.firstElementChild as HTMLElement;
};
const cssColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function GoogleMap({ apiKey, mapId, trucks, selectedId, trail, trip, onSelect, onRoute }: MapProps & { apiKey: string; mapId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const ctx = useRef<Ctx | null>(null);
  const ends = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const framed = useRef<string | null>(null);
  const callbacks = useRef({ onSelect, onRoute });
  useEffect(() => {
    callbacks.current = { onSelect, onRoute };
  }, [onSelect, onRoute]);

  useEffect(() => {
    let cancelled = false;
    // Google calls this when the key is wrong, restricted or has no billing.
    (window as typeof window & { gm_authFailure?: () => void }).gm_authFailure = () =>
      setFailed("Google rejected the map key. Check the key, its restrictions and billing.");
    (async () => {
      try {
        await loadGoogleMaps(apiKey);
        const { Map: GMap, Polyline } = (await google.maps.importLibrary("maps")) as google.maps.MapsLibrary & { Polyline: typeof google.maps.Polyline };
        const { AdvancedMarkerElement } = (await google.maps.importLibrary("marker")) as google.maps.MarkerLibrary;
        if (cancelled || !box.current) return;
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        const map = new GMap(box.current, {
          center: { lat: -6.82, lng: 39.25 },
          zoom: 12,
          mapId,
          colorScheme: dark ? "DARK" : "LIGHT",
          streetViewControl: false,
          mapTypeControl: false,
        });
        const color = cssColor("--color-primary") || "#0f766e";
        ctx.current = {
          map,
          Marker: AdvancedMarkerElement,
          markers: new Map(),
          trail: new (Polyline ?? google.maps.Polyline)({ map, strokeColor: cssColor("--color-orange") || "#ea580c", strokeWeight: 4 }),
          road: new (Polyline ?? google.maps.Polyline)({ map, strokeColor: color, strokeWeight: 5, strokeOpacity: 0.75 }),
        };
        setReady(true);
      } catch (e) {
        console.error(e);
        if (!cancelled) setFailed("Google Maps could not be loaded. Check your connection and refresh.");
      }
    })();
    return () => {
      cancelled = true;
      ctx.current = null;
      framed.current = null;
    };
  }, [apiKey, mapId]);

  useEffect(() => {
    const c = ctx.current;
    if (!ready || !c) return;
    const seen = new Set<string>();
    for (const t of trucks) {
      seen.add(t.id);
      const content = element(truckPin(t, t.id === selectedId));
      let marker = c.markers.get(t.id);
      if (!marker) {
        marker = new c.Marker({ map: c.map, position: { lat: t.lat, lng: t.lng }, title: t.plate, content, gmpClickable: true });
        marker.addEventListener("gmp-click", () => callbacks.current.onSelect?.(t.id));
        c.markers.set(t.id, marker);
      } else {
        update(marker, { position: { lat: t.lat, lng: t.lng }, content });
      }
      update(marker, { zIndex: t.id === selectedId ? 1000 : 1 });
    }
    for (const [id, marker] of c.markers) {
      if (!seen.has(id)) {
        update(marker, { map: null });
        c.markers.delete(id);
      }
    }
    c.trail.setPath(trail.map(([lat, lng]) => ({ lat, lng })));
  }, [ready, trucks, selectedId, trail]);

  // The trip changes rarely; positions change every few seconds.
  const tripKey = trip ? `${trip.key}|${trip.pickup.at}|${trip.dropoff.at}` : "";
  const latest = useRef({ trip, trucks });
  useEffect(() => {
    latest.current = { trip, trucks };
  }, [trip, trucks]);

  useEffect(() => {
    const c = ctx.current;
    if (!ready || !c) return;
    let cancelled = false;
    const t = latest.current.trip;
    c.road.setPath([]);
    for (const m of ends.current) update(m, { map: null });
    ends.current = [];
    if (!t) return;
    const stops = [
      { ...t.pickup, letter: "A" },
      { ...t.dropoff, letter: "B" },
    ];
    ends.current = stops.map((e) => new c.Marker({ map: c.map, position: { lat: e.at[0], lng: e.at[1] }, title: e.name, content: element(`<span class="track-end">${e.letter}</span>`) }));
    roadRoute(t.pickup.at, t.dropoff.at)
      .then((road) => {
        if (cancelled) return;
        c.road.setPath(road.path);
        callbacks.current.onRoute?.({ key: t.key, km: road.km, minutes: road.minutes, straight: false });
      })
      .catch((e) => {
        console.error(e);
        if (cancelled) return;
        c.road.setPath(stops.map((end) => ({ lat: end.at[0], lng: end.at[1] })));
        callbacks.current.onRoute?.({ key: t.key, km: null, minutes: null, straight: true });
      });
    return () => {
      cancelled = true;
    };
  }, [ready, tripKey]);

  // Move the camera only when the chosen truck or trip changes, so the user can pan freely.
  useEffect(() => {
    const c = ctx.current;
    const { trip: t, trucks: all } = latest.current;
    const want = `${selectedId}|${tripKey}`;
    if (!ready || !c || framed.current === want) return;
    const truck = all.find((x) => x.id === selectedId);
    const points = [
      ...(t ? [t.pickup.at, t.dropoff.at] : []),
      ...(truck ? [[truck.lat, truck.lng] as LatLng] : t ? [] : all.map((x) => [x.lat, x.lng] as LatLng)),
    ];
    if (points.length === 0) return;
    framed.current = want;
    if (points.length === 1) {
      c.map.setCenter({ lat: points[0][0], lng: points[0][1] });
      c.map.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const [lat, lng] of points) bounds.extend({ lat, lng });
    c.map.fitBounds(bounds, 56);
  }, [ready, selectedId, tripKey, trucks.length]);

  return (
    <>
      {failed ? <div role="alert" className="track-note is-danger m-0">{failed}</div> : null}
      <div ref={box} className="track-map" aria-label="Map of truck positions and trip route" />
    </>
  );
}
