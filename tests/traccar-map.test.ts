import { test } from "node:test";
import assert from "node:assert/strict";
import { mapTraccar, traccarBase } from "../src/lib/tracking/traccar-map";

const devices = [
  { id: 1, name: "T 123 ABC", uniqueId: "358000111", disabled: false },
  { id: 2, name: "T 456 DEF", uniqueId: "358000222" },
  { id: 3, name: "Old", uniqueId: "358000333", disabled: true },
];
const pos = (o: object) => ({ deviceId: 1, latitude: -6.8, longitude: 39.28, speed: 10, course: 90, fixTime: "2026-12-24T10:00:00.000+00:00", ...o });

test("speed is converted from knots to km/h and device identifiers are used", () => {
  const [p] = mapTraccar(devices, [pos({ speed: 10 })]);
  assert.equal(p.deviceId, "358000111");
  assert.equal(p.plate, "T 123 ABC");
  assert.equal(p.speedKmh, 19); // 10 knots = 18.52 km/h
  assert.equal(p.heading, 90);
  assert.equal(p.recordedAt, "2026-12-24T10:00:00.000Z");
});

test("disabled devices, unknown devices, 0,0 positions and bad rows are skipped", () => {
  const rows = mapTraccar(devices, [pos({}), pos({ deviceId: 3 }), pos({ deviceId: 99 }), pos({ deviceId: 2, latitude: 0, longitude: 0 }), { nonsense: true }, pos({ deviceId: 2, latitude: 200 })]);
  assert.equal(rows.length, 1);
});

test("falls back to device time and treats missing speed as 0", () => {
  const [p] = mapTraccar(devices, [pos({ fixTime: null, deviceTime: "2026-12-24T09:00:00Z", speed: null })]);
  assert.equal(p.speedKmh, 0);
  assert.equal(p.recordedAt, "2026-12-24T09:00:00.000Z");
});

test("an empty list is fine, but data that matches nothing is an error", () => {
  assert.deepEqual(mapTraccar(devices, []), []);
  assert.throws(() => mapTraccar(devices, [pos({ deviceId: 99 })]), /did not match/);
  assert.throws(() => mapTraccar({}, []), /unexpected/);
});

test("server address is tidied", () => {
  assert.equal(traccarBase("https://server.traccar.org/"), "https://server.traccar.org");
  assert.equal(traccarBase(" http://10.0.0.5:8082/api/ "), "http://10.0.0.5:8082");
});
