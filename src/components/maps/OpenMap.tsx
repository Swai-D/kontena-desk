"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { truckPin, type MapProps } from "./types";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function OpenMap({ trucks, selectedId, trail, trip, tileUrl, onSelect, onRoute }: MapProps & { tileUrl: string }) {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<{ L: typeof Leaflet; map: Leaflet.Map; markers: Map<string, Leaflet.Marker>; line: Leaflet.Polyline; plan: Leaflet.LayerGroup } | null>(null);
  const centred = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);
  const routed = useRef(onRoute);
  useEffect(() => {
    routed.current = onRoute;
  }, [onRoute]);

  useEffect(() => {
    let cancelled = false;
    let resizer: ResizeObserver | undefined;
    (async () => {
      // Leaflet needs the browser, so it is loaded here and not at the top.
      const L = await import("leaflet");
      if (cancelled || !box.current) return;
      const map = L.map(box.current, { zoomControl: false }).setView([-6.82, 39.25], 12);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer(tileUrl, { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
      const line = L.polyline([], { className: "track-trail", weight: 4 }).addTo(map);
      ref.current = { L, map, markers: new Map(), line, plan: L.layerGroup().addTo(map) };
      resizer = new ResizeObserver(() => map.invalidateSize());
      resizer.observe(box.current);
      setReady(true);
    })();
    return () => {
      cancelled = true;
      resizer?.disconnect();
      ref.current?.map.remove();
      ref.current = null;
      centred.current = null;
    };
  }, [tileUrl]);

  useEffect(() => {
    const m = ref.current;
    if (!ready || !m) return;
    const seen = new Set<string>();
    for (const t of trucks) {
      seen.add(t.id);
      const icon = m.L.divIcon({
        className: "",
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        html: truckPin(t, t.id === selectedId),
      });
      let marker = m.markers.get(t.id);
      if (!marker) {
        marker = m.L.marker([t.lat, t.lng], { icon, title: t.plate, alt: t.plate }).addTo(m.map);
        marker.bindTooltip(escapeHtml(t.plate), { direction: "top", offset: [0, -16] });
        marker.on("click", () => select.current?.(t.id));
        m.markers.set(t.id, marker);
      } else {
        marker.setLatLng([t.lat, t.lng]).setIcon(icon);
      }
      marker.setZIndexOffset(t.id === selectedId ? 1000 : 0);
    }
    for (const [id, marker] of m.markers) {
      if (!seen.has(id)) {
        marker.remove();
        m.markers.delete(id);
      }
    }
    m.line.setLatLngs(trail);

  }, [ready, trucks, selectedId, trail]);

  // Trip ends and a straight line between them (road routes need Google).
  const tripKey = trip ? `${trip.key}|${trip.pickup.at}|${trip.dropoff.at}` : "";
  const latest = useRef({ trip, trucks });
  useEffect(() => {
    latest.current = { trip, trucks };
  }, [trip, trucks]);

  useEffect(() => {
    const m = ref.current;
    const t = latest.current.trip;
    if (!ready || !m) return;
    m.plan.clearLayers();
    if (!t) return;
    m.L.polyline([t.pickup.at, t.dropoff.at], { className: "track-trail", weight: 3, dashArray: "6 8" }).addTo(m.plan);
    for (const [end, letter] of [[t.pickup, "A"], [t.dropoff, "B"]] as const) {
      const icon = m.L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<span class="track-end">${letter}</span>` });
      m.L.marker(end.at, { icon, title: end.name, alt: end.name }).addTo(m.plan);
    }
    routed.current?.({ key: t.key, km: null, minutes: null, straight: true });
  }, [ready, tripKey]);

  // Move the camera only when the chosen truck or trip changes, so the user can pan freely.
  useEffect(() => {
    const m = ref.current;
    const { trip: t, trucks: all } = latest.current;
    const want = `${selectedId}|${tripKey}`;
    if (!ready || !m || centred.current === want) return;
    const truck = all.find((x) => x.id === selectedId);
    const points = [
      ...(t ? [t.pickup.at, t.dropoff.at] : []),
      ...(truck ? [[truck.lat, truck.lng] as [number, number]] : t ? [] : all.map((x) => [x.lat, x.lng] as [number, number])),
    ];
    if (points.length === 0) return;
    centred.current = want;
    m.map.fitBounds(m.L.latLngBounds(points), { padding: [48, 48], maxZoom: 14 });
  }, [ready, selectedId, tripKey, trucks.length]);

  return <div ref={box} className="track-map" aria-label="Map of truck positions" />;
}
