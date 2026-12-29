/** The details a client, depot or gate asks for when a truck is coming to collect or drop a container. */
export type VehicleShare = {
  truckPlate: string | null;
  trailerPlate: string | null;
  driverName: string | null;
  licenceNumber: string | null;
  phones: (string | null | undefined)[];
  capacityTons: number | null;
};

/** Plain text, one fact per line, with any missing fact left out. */
export function vehicleShareText(v: VehicleShare): string {
  const phones = v.phones.map((p) => (p ?? "").trim()).filter(Boolean);
  const tons = v.capacityTons && v.capacityTons > 0 ? `${Number(v.capacityTons.toFixed(2))} ${v.capacityTons === 1 ? "ton" : "tons"}` : null;
  return [
    v.truckPlate ? `Horse: ${v.truckPlate}` : null,
    v.trailerPlate ? `Trailer: ${v.trailerPlate}` : null,
    v.driverName ? `Driver: ${v.driverName}` : null,
    v.licenceNumber ? `Licence no.: ${v.licenceNumber}` : null,
    phones.length ? [`Phone: ${phones[0]}`, ...phones.slice(1)].join("\n") : null,
    tons ? `Capacity: ${tons}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
