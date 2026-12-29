"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { STALE_MINUTES, type TrackedTruck, type TrackingSnapshot } from "@/lib/tracking/types";
import { routeSummary } from "@/components/maps/JobMap";
import { TripMap } from "@/components/maps/TripMap";
import type { MapTrip, RouteInfo } from "@/components/maps/types";
import type { MapsConfig } from "@/lib/maps-config";
import { isValidLatLng } from "@/lib/geo";
import { shareTruck } from "@/app/(app)/tracking/actions";

const REFRESH_MS = 15_000;
const TZ = "Africa/Dar_es_Salaam";
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const time = (iso: string | null) => (iso ? clock.format(new Date(iso)) : "—");

type State = "moving" | "speeding" | "stopped" | "offline";
const stateLabel: Record<State, string> = { moving: "Moving", speeding: "Over speed", stopped: "Stopped", offline: "No signal" };
const stateIcon: Record<State, string> = { moving: "navigation-arrow", speeding: "warning", stopped: "pause-circle", offline: "wifi-slash" };

function stateOf(t: TrackedTruck, limit: number, now: number): State {
  const p = t.position;
  if (!p || !isValidLatLng([p.lat, p.lng]) || now - Date.parse(p.recordedAt) > STALE_MINUTES * 60_000) return "offline";
  if (p.speedKmh > limit) return "speeding";
  return p.speedKmh > 3 ? "moving" : "stopped";
}

export function LiveTracking({ initial, initialTruckId, config }: { initial: TrackingSnapshot; initialTruckId?: string; config: MapsConfig }) {
  const [data, setData] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pickedJob, setPickedJob] = useState<string | null>(null);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    initial.trucks.find((t) => t.id === initialTruckId)?.id ?? initial.trucks.find((t) => t.position)?.id ?? initial.trucks[0]?.id ?? null,
  );

  useEffect(() => {
    let busy = false;
    const refresh = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const res = await fetch("/tracking/positions", { cache: "no-store" });
        if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error();
        setData(await res.json());
        setProblem(null);
      } catch {
        setProblem("Live updates stopped. Check your connection or sign in again.");
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // Server time of the last answer, so a wrong phone clock does not mark everything offline.
  const now = Date.parse(data.fetchedAt);
  const states = useMemo(() => new Map(data.trucks.map((t) => [t.id, stateOf(t, data.speedLimitKmh, now)])), [data, now]);
  const list = data.trucks.filter((t) => `${t.plate} ${t.driver?.name ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = data.trucks.find((t) => t.id === selectedId) ?? null;

  // The WhatsApp message is built on the server, because it holds the driver's licence number and phones.
  // It is fetched when a truck is chosen (and again if its driver or trailer changes), so the button is a plain link.
  const [share, setShare] = useState<{ link: string; complete: boolean; key: string } | null>(null);
  const shareKey = selected ? `${selected.id}|${selected.driver?.name ?? ""}|${selected.trailer ?? ""}` : "";
  useEffect(() => {
    if (!selected) return;
    let live = true;
    shareTruck(selected.id)
      .then((r) => live && setShare(r ? { link: r.link, complete: r.complete, key: shareKey } : null))
      .catch(() => live && setShare(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareKey]);
  const moving = data.trucks.filter((t) => ["moving", "speeding"].includes(states.get(t.id)!)).length;
  const online = data.trucks.filter((t) => states.get(t.id) !== "offline").length;
  const markers = useMemo(
    () => data.trucks.flatMap((t) => (t.position && isValidLatLng([t.position.lat, t.position.lng]) ? [{ id: t.id, plate: t.plate, lat: t.position.lat, lng: t.position.lng, heading: t.position.heading, state: states.get(t.id)! }] : [])),
    [data, states],
  );
  const trail = useMemo(() => selected?.position?.trail?.filter(isValidLatLng) ?? [], [selected]);
  const select = useCallback((id: string) => setSelectedId(id), []);
  const p = selected?.position;
  const state = selected ? states.get(selected.id)! : "offline";
  // The trip on the map: the one clicked, else the one on the road, else the one assigned.
  const job =
    selected?.jobs.find((j) => j.id === pickedJob) ??
    selected?.jobs.find((j) => j.status === "IN_TRANSIT") ??
    selected?.jobs.find((j) => j.status === "ASSIGNED") ??
    null;
  const trip: MapTrip | null =
    job?.pickupAt && job.dropoffAt ? { key: job.id, pickup: { name: job.pickup, at: job.pickupAt }, dropoff: { name: job.dropoff, at: job.dropoffAt } } : null;

  return (
    <>
      {data.source === "demo" ? (
        <div className="track-note is-warning"><strong>Demo data.</strong> These positions are invented. Real locations appear once the GPS provider is connected.</div>
      ) : null}
      {data.source === "off" ? <div className="track-note">No GPS provider is connected yet, so trucks have no location.</div> : null}
      {data.error || problem ? <div role="alert" className="track-note is-danger">{problem ?? data.error}</div> : null}

      <div className="track-layout">
        <section className="track-panel track-fleet">
          <div className="track-head">
            <h1 className="text-lg font-bold text-gray-900 mb-0">Live tracking</h1>
            <p className="truck-hint">{moving} of {data.trucks.length} trucks moving</p>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search plate or driver" aria-label="Search trucks" className="track-search" />
          </div>
          <ul className="track-list">
            {list.map((t) => {
              const s = states.get(t.id)!;
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => setSelectedId(t.id)} aria-pressed={t.id === selectedId} className="track-item">
                    <i className={`ph-fill ph-${stateIcon[s]} track-${s}`} />
                    <span>
                      <span className="block text-xs font-semibold text-title">{t.plate}</span>
                      <span className="truck-hint">{stateLabel[s]}{t.position && s !== "offline" ? ` · ${t.position.speedKmh} km/h` : ""}{t.driver ? ` · ${t.driver.name}` : ""}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length === 0 ? <li className="truck-hint p-3">No trucks match.</li> : null}
          </ul>
          <div className="track-foot">
            <span className="truck-hint">Trackers online</span>
            <strong className="text-title text-sm">{online} / {data.trucks.length}</strong>
          </div>
        </section>

        <section className="track-panel track-mapwrap">
          <TripMap config={config} trucks={markers} selectedId={selectedId} trail={trail} trip={trip} onSelect={select} onRoute={setRoute} />
        </section>

        <section className="track-panel track-detail" aria-label="Selected truck">
          {!selected ? <p className="truck-hint p-3">Add a truck to start tracking.</p> : (
            <>
              <div className="track-head">
                <h2 className="text-lg font-bold text-gray-900 mb-0">{selected.plate}</h2>
                <p className="truck-hint">{selected.model || "Truck"}{selected.trailer ? ` · Trailer ${selected.trailer}` : ""}</p>
                <p className={`text-xs font-semibold mt-2 mb-0 track-${state}`}>● {stateLabel[state]}{p && state !== "offline" ? ` · ${p.speedKmh} km/h` : ""}</p>
                <p className="truck-hint">{p ? `Last update ${time(p.recordedAt)}` : "No location received"}</p>
              </div>
              <div className="track-body">
                {state === "speeding" ? (
                  <div className="track-note is-danger">Over speed by {p!.speedKmh - data.speedLimitKmh} km/h (limit {data.speedLimitKmh}).</div>
                ) : null}
                <h3 className="text-sm font-semibold text-title mb-2">Trips today</h3>
                {selected.jobs.length === 0 ? <p className="truck-hint">No active or delivered job today.</p> : (
                  <ol className="truck-timeline track-trips">
                    {selected.jobs.map((j) => (
                      <li key={j.id} className={j.status === "IN_TRANSIT" ? "is-current" : j.status === "DELIVERED" ? "is-done" : ""}>
                        <button type="button" className="track-trip" aria-pressed={j.id === job?.id} onClick={() => setPickedJob(j.id)}>
                          <span className="block text-xs font-semibold text-title">{j.pickup} → {j.dropoff}</span>
                          <span className="truck-hint">{j.jobNumber} · {j.size} · {j.customer}</span>
                          <span className="truck-hint">
                            {j.status === "DELIVERED" ? `Delivered ${time(j.deliveredAt)}` : j.status === "IN_TRANSIT" ? `In transit since ${time(j.startedAt)}` : "Assigned, not started"}
                          </span>
                        </button>
                        {j.id === job?.id ? (
                          <span className="truck-hint mt-1">
                            {!j.pickupAt || !j.dropoffAt ? (
                              <>Add coordinates in <Link href="/locations" className="text-primary">Locations</Link> to see this route.</>
                            ) : route?.key === j.id ? (
                              routeSummary(route)
                            ) : null}{" "}
                            <Link href={`/jobs/${j.id}`} className="text-primary">Open job</Link>
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div className="track-foot">
                {selected.driver?.phone ? (
                  <a href={`tel:${selected.driver.phone.replace(/\s/g, "")}`} className="btn-sm bg-primary border border-primary text-white"><i className="ph ph-phone" /> Call driver</a>
                ) : <span className="truck-hint">{selected.driver ? selected.driver.name : "No driver on a job"}</span>}
                {share && share.key === shareKey ? (
                  <a href={share.link} target="_blank" rel="noopener noreferrer" className="btn-sm bg-white border border-border-color text-gray-900" title={share.complete ? "Truck, trailer, driver, licence, phone and capacity" : "Some details are missing: assign a truck, trailer and driver on the job"}>
                    <i className="ph ph-whatsapp-logo" /> Share on WhatsApp
                  </a>
                ) : null}
                <Link href={`/trucks/${selected.id}`} className="btn-sm bg-white border border-border-color text-gray-900">Truck page</Link>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
