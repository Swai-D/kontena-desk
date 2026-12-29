import assert from "node:assert/strict";
import test from "node:test";
import { vehicleShareText } from "../src/lib/vehicle-share-text";

test("vehicleShareText lists every fact on its own line", () => {
  const text = vehicleShareText({
    truckPlate: "T473DWZ",
    trailerPlate: "T829 DLH",
    driverName: "MARICK SILAJI ZEPHANIA",
    licenceNumber: "4004978487",
    phones: ["+255765130909", "+255786117559"],
    capacityTons: 31,
  });
  assert.equal(
    text,
    "Horse: T473DWZ\nTrailer: T829 DLH\nDriver: MARICK SILAJI ZEPHANIA\nLicence no.: 4004978487\nPhone: +255765130909\n+255786117559\nCapacity: 31 tons",
  );
});

test("vehicleShareText leaves out what is missing", () => {
  const text = vehicleShareText({
    truckPlate: "T1 AAA",
    trailerPlate: null,
    driverName: null,
    licenceNumber: null,
    phones: [null, "  "],
    capacityTons: null,
  });
  assert.equal(text, "Horse: T1 AAA");
});

test("vehicleShareText says 1 ton for one ton", () => {
  const text = vehicleShareText({ truckPlate: null, trailerPlate: null, driverName: null, licenceNumber: null, phones: [], capacityTons: 1 });
  assert.equal(text, "Capacity: 1 ton");
});
