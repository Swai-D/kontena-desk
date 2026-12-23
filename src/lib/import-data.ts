import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type {
  BillingCycle,
  ContainerSize,
  CustomerType,
  EmployeeRole,
  EmployeeStatus,
  InventoryCategory,
  LocationType,
  TruckStatus,
} from "@/generated/prisma/client";
import { parseCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import {
  importDefinition,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  type ImportDefinition,
  type ImportPreview,
  type ImportPreviewRow,
  type ImportType,
} from "@/lib/import-catalog";
import { parseLocalDate } from "@/lib/jobs";

type Db = Prisma.TransactionClient;

type SheetRow = {
  row: number;
  cells: string[];
  values: Record<string, string>;
  baseErrors: string[];
};

type Sheet = {
  type: ImportType;
  def: ImportDefinition;
  rows: SheetRow[];
};

type ReadResult = { sheet: Sheet } | { fatal: string };

type PreparedInventory = {
  name: string;
  sku: string | null;
  category: InventoryCategory;
  unit: string;
  reorderLevel: number;
  unitCost: number;
  location: string | null;
  openingQuantity: number;
};

type PreparedRecords =
  | Prisma.CustomerCreateManyInput[]
  | Prisma.LocationCreateManyInput[]
  | Prisma.RouteRateCreateManyInput[]
  | Prisma.TruckCreateManyInput[]
  | Prisma.EmployeeCreateManyInput[]
  | PreparedInventory[];

type ValidationResult = {
  rows: ImportPreviewRow[];
  records: PreparedRecords;
};

const CUSTOMER_TYPES = ["SHIPPING_LINE", "CONTAINER_DEPOT", "CLEARING_AGENT"] as const;
const BILLING_CYCLES = ["PER_JOB", "WEEKLY", "MONTHLY"] as const;
const LOCATION_TYPES = ["PORT", "DEPOT", "ICD", "CFS", "YARD", "OTHER"] as const;
const TRUCK_STATUSES = ["AVAILABLE", "MAINTENANCE", "INACTIVE"] as const;
const EMPLOYEE_ROLES = ["DRIVER", "TURNBOY", "MECHANIC", "OFFICE", "OTHER"] as const;
const EMPLOYEE_STATUSES = ["ACTIVE", "ON_LEAVE", "TERMINATED"] as const;
const INVENTORY_CATEGORIES = ["TYRE", "OIL_LUBRICANT", "SPARE_PART", "TOOL", "OTHER"] as const;

const normalizeKey = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const optionalText = (raw: string, label: string, errors: string[]): string | null => {
  if (!raw) return null;
  if (raw.length > 200) {
    errors.push(`${label} must be 200 characters or fewer.`);
    return null;
  }
  return raw;
};

const optionalEmail = (raw: string, label: string, errors: string[]): string | null => {
  if (!raw) return null;
  const value = raw.toLowerCase();
  if (value.length > 200 || !z.email().safeParse(value).success) {
    errors.push(`${label} must be a valid email address.`);
    return null;
  }
  return value;
};

const optionalDate = (raw: string, label: string, errors: string[]): Date | null => {
  if (!raw) return null;
  const date = parseLocalDate(raw);
  if (!date) errors.push(`${label} must be a date in yyyy-mm-dd format.`);
  return date;
};

const optionalWhole = (raw: string, label: string, max: number, errors: string[], min = 0): number | null => {
  if (!raw) return null;
  const value = raw.replace(/[,\s]/g, "");
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    errors.push(`${label} must be a whole number between ${min.toLocaleString("en-US")} and ${max.toLocaleString("en-US")}.`);
    return null;
  }
  return Number(value);
};

const requiredWhole = (raw: string, label: string, min: number, max: number, errors: string[]): number | null => {
  if (!raw) {
    errors.push(`${label} is required.`);
    return null;
  }
  return optionalWhole(raw, label, max, errors, min);
};

function enumValue<T extends string>(raw: string, values: readonly T[], label: string, errors: string[]): T | undefined {
  if (!raw) {
    errors.push(`${label} is required.`);
    return undefined;
  }
  const normalized = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if ((values as readonly string[]).includes(normalized)) return normalized as T;
  errors.push(`Invalid ${label.toLowerCase()} "${raw}". Use one of: ${values.join(", ")}.`);
  return undefined;
}

function enumOrDefault<T extends string>(
  raw: string,
  values: readonly T[],
  label: string,
  fallback: T,
  errors: string[],
): T {
  if (!raw) return fallback;
  return enumValue(raw, values, label, errors) ?? fallback;
}

function containerSizeValue(raw: string, errors: string[]): ContainerSize | undefined {
  if (!raw) {
    errors.push("Container size is required.");
    return undefined;
  }
  const value = raw.toUpperCase().replace(/[\s_-]+/g, "");
  if (value === "20" || value === "20FT" || value === "FT20") return "FT20";
  if (value === "40" || value === "40FT" || value === "FT40") return "FT40";
  errors.push(`Invalid container size "${raw}". Use 20ft or 40ft.`);
  return undefined;
}

function readSheet(type: ImportType, csvText: string): ReadResult {
  const def = importDefinition(type);
  if (!csvText.trim()) return { fatal: "The CSV is empty. Paste the file contents or choose a CSV file." };
  if (new TextEncoder().encode(csvText).length > MAX_IMPORT_BYTES) {
    return { fatal: "The CSV is too large. Keep it under 1 MB, or split it into smaller files." };
  }

  let parsed: string[][];
  try {
    parsed = parseCsv(csvText);
  } catch (error) {
    return { fatal: error instanceof Error ? error.message : "The CSV could not be read." };
  }
  if (parsed.length === 0) return { fatal: "The CSV is empty." };

  const [header, ...dataRows] = parsed;
  const aliases = new Map<string, { key: string; label: string }>();
  for (const col of def.columns) {
    for (const name of [col.key, col.label, ...(col.aliases ?? [])]) {
      aliases.set(normalizeKey(name), { key: col.key, label: col.label });
    }
  }

  const keyIndex = new Map<string, number>();
  const unknown: string[] = [];
  const blankHeaderIndexes: number[] = [];
  for (let i = 0; i < header.length; i++) {
    const raw = header[i].trim();
    if (!raw) {
      blankHeaderIndexes.push(i);
      continue;
    }
    const col = aliases.get(normalizeKey(raw));
    if (!col) {
      unknown.push(raw);
      continue;
    }
    if (keyIndex.has(col.key)) {
      return { fatal: `Column "${col.label}" appears more than once in the header row.` };
    }
    keyIndex.set(col.key, i);
  }
  if (unknown.length > 0) {
    return {
      fatal: `Unrecognized column${unknown.length === 1 ? "" : "s"}: ${unknown.join(", ")}. Download the template for the expected columns.`,
    };
  }
  const missing = def.columns.filter((col) => col.required && !keyIndex.has(col.key));
  if (missing.length > 0) {
    return {
      fatal: `Missing required column${missing.length === 1 ? "" : "s"}: ${missing.map((col) => col.label).join(", ")}.`,
    };
  }
  if (dataRows.length === 0) return { fatal: "The CSV has a header row but no data rows." };
  if (dataRows.length > MAX_IMPORT_ROWS) {
    return { fatal: `Too many rows (${dataRows.length}). Import at most ${MAX_IMPORT_ROWS} rows at a time.` };
  }

  const rows: SheetRow[] = dataRows.map((raw, index) => {
    const values: Record<string, string> = {};
    for (const col of def.columns) {
      const at = keyIndex.get(col.key);
      values[col.key] = at === undefined ? "" : (raw[at] ?? "").trim();
    }
    const cells = def.columns.map((col) => values[col.key]);
    const baseErrors: string[] = [];
    const extra = [...raw.slice(header.length), ...blankHeaderIndexes.map((i) => raw[i] ?? "")];
    if (extra.some((cell) => cell.trim() !== "")) {
      baseErrors.push("The row has values outside the columns named in the header.");
    }
    return { row: index + 2, cells, values, baseErrors };
  });

  return { sheet: { type, def, rows } };
}

async function validateCustomers(client: Db, sheet: Sheet): Promise<{ rows: ImportPreviewRow[]; records: Prisma.CustomerCreateManyInput[] }> {
  const existing = await client.customer.findMany({ select: { name: true } });
  const existingNames = new Set(existing.map((c) => c.name.toLowerCase()));
  const seenNames = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const records: Prisma.CustomerCreateManyInput[] = [];

  for (const row of sheet.rows) {
    const errors = [...row.baseErrors];
    const v = row.values;
    const name = v.name;
    if (!name) errors.push("Customer name is required.");
    else if (name.length < 2 || name.length > 120) errors.push("Customer name must be 2 to 120 characters.");
    const type = enumValue<CustomerType>(v.type, CUSTOMER_TYPES, "Type", errors);
    const contactPerson = optionalText(v.contactPerson, "Contact person", errors);
    const phone = optionalText(v.phone, "Phone", errors);
    const email = optionalEmail(v.email, "Email", errors);
    const tin = optionalText(v.tin, "TIN", errors);
    const address = optionalText(v.address, "Address", errors);
    const billingCycle = enumOrDefault<BillingCycle>(v.billingCycle, BILLING_CYCLES, "Billing cycle", "MONTHLY", errors);

    let paymentTermsDays = 30;
    if (v.paymentTermsDays) {
      const digits = v.paymentTermsDays.replace(/[,\s]/g, "");
      if (!/^\d{1,3}$/.test(digits) || Number(digits) > 365) {
        errors.push("Payment terms must be between 0 and 365 days.");
      } else {
        paymentTermsDays = Number(digits);
      }
    }

    if (name) {
      const key = name.toLowerCase();
      if (existingNames.has(key)) errors.push("A customer with this name already exists.");
      if (seenNames.has(key)) errors.push("Duplicate customer name in this file.");
    }

    if (errors.length === 0 && name && type) {
      seenNames.add(name.toLowerCase());
      records.push({ name, type, contactPerson, phone, email, tin, address, billingCycle, paymentTermsDays });
    }
    rows.push({ row: row.row, cells: row.cells, errors });
  }
  return { rows, records };
}

async function validateLocations(client: Db, sheet: Sheet): Promise<{ rows: ImportPreviewRow[]; records: Prisma.LocationCreateManyInput[] }> {
  const existing = await client.location.findMany({ select: { name: true } });
  const existingNames = new Set(existing.map((l) => l.name.toLowerCase()));
  const seenNames = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const records: Prisma.LocationCreateManyInput[] = [];

  for (const row of sheet.rows) {
    const errors = [...row.baseErrors];
    const v = row.values;
    const name = v.name;
    if (!name) errors.push("Location name is required.");
    else if (name.length < 2 || name.length > 100) errors.push("Location name must be 2 to 100 characters.");
    const type = enumOrDefault<LocationType>(v.type, LOCATION_TYPES, "Type", "DEPOT", errors);
    const area = optionalText(v.area, "Area", errors);

    let latitude: number | null = null;
    let longitude: number | null = null;
    if (v.latitude || v.longitude) {
      if (!v.latitude || !v.longitude) {
        errors.push("Enter both latitude and longitude, or leave both blank.");
      } else {
        const lat = Number(v.latitude);
        const lng = Number(v.longitude);
        const latOk = Number.isFinite(lat) && lat >= -90 && lat <= 90;
        const lngOk = Number.isFinite(lng) && lng >= -180 && lng <= 180;
        if (!latOk) errors.push("Latitude must be a number between -90 and 90.");
        if (!lngOk) errors.push("Longitude must be a number between -180 and 180.");
        if (latOk && lngOk) {
          latitude = lat;
          longitude = lng;
        }
      }
    }

    if (name) {
      const key = name.toLowerCase();
      if (existingNames.has(key)) errors.push("A location with that name already exists.");
      if (seenNames.has(key)) errors.push("Duplicate location name in this file.");
    }

    if (errors.length === 0 && name) {
      seenNames.add(name.toLowerCase());
      records.push({ name, type, area, latitude, longitude });
    }
    rows.push({ row: row.row, cells: row.cells, errors });
  }
  return { rows, records };
}

async function validateRates(client: Db, sheet: Sheet): Promise<{ rows: ImportPreviewRow[]; records: Prisma.RouteRateCreateManyInput[] }> {
  const [locations, customers, activeRates] = await Promise.all([
    client.location.findMany({ select: { id: true, name: true } }),
    client.customer.findMany({ select: { id: true, name: true } }),
    client.routeRate.findMany({
      where: { isActive: true },
      select: { fromId: true, toId: true, containerSize: true, customerId: true },
    }),
  ]);
  const locationByName = new Map(locations.map((l) => [l.name.toLowerCase(), l]));
  const customerByName = new Map(customers.map((c) => [c.name.toLowerCase(), c]));
  const rateKey = (fromId: string, toId: string, size: ContainerSize, customerId: string | null) =>
    `${fromId}|${toId}|${size}|${customerId ?? ""}`;
  const existingKeys = new Set(activeRates.map((r) => rateKey(r.fromId, r.toId, r.containerSize, r.customerId)));
  const seenKeys = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const records: Prisma.RouteRateCreateManyInput[] = [];

  for (const row of sheet.rows) {
    const errors = [...row.baseErrors];
    const v = row.values;
    const from = v.from ? locationByName.get(v.from.toLowerCase()) : undefined;
    const to = v.to ? locationByName.get(v.to.toLowerCase()) : undefined;
    if (!v.from) errors.push("From location is required.");
    else if (!from) errors.push(`From location "${v.from}" was not found. Import locations first.`);
    if (!v.to) errors.push("To location is required.");
    else if (!to) errors.push(`To location "${v.to}" was not found. Import locations first.`);
    if (from && to && from.id === to.id) errors.push("From and to locations must be different.");

    const containerSize = containerSizeValue(v.containerSize, errors);
    const price = requiredWhole(v.price, "Price", 1, 100_000_000, errors);
    let customerId: string | null = null;
    if (v.customer) {
      const customer = customerByName.get(v.customer.toLowerCase());
      if (!customer) errors.push(`Customer "${v.customer}" was not found. Import customers first.`);
      else customerId = customer.id;
    }
    const effectiveFrom = optionalDate(v.effectiveFrom, "Effective from", errors);

    if (from && to && from.id !== to.id && containerSize && (!v.customer || customerId !== null)) {
      const key = rateKey(from.id, to.id, containerSize, customerId);
      if (existingKeys.has(key)) {
        errors.push(
          `An active ${containerSize === "FT20" ? "20ft" : "40ft"} ${customerId ? "customer" : "standard"} rate for ${from.name} → ${to.name} already exists.`,
        );
      }
      if (seenKeys.has(key)) errors.push("Duplicate rate for this route, size and customer in this file.");
    }

    if (errors.length === 0 && from && to && containerSize && price !== null) {
      seenKeys.add(rateKey(from.id, to.id, containerSize, customerId));
      records.push({
        fromId: from.id,
        toId: to.id,
        containerSize,
        price,
        customerId,
        ...(effectiveFrom ? { effectiveFrom } : {}),
      });
    }
    rows.push({ row: row.row, cells: row.cells, errors });
  }
  return { rows, records };
}

async function validateTrucks(client: Db, sheet: Sheet): Promise<{ rows: ImportPreviewRow[]; records: Prisma.TruckCreateManyInput[] }> {
  const existing = await client.truck.findMany({ select: { plateNumber: true, trackerId: true } });
  const existingPlates = new Set(existing.map((t) => t.plateNumber.toLowerCase()));
  const existingTrackers = new Set(existing.flatMap((t) => (t.trackerId ? [t.trackerId] : [])));
  const seenPlates = new Set<string>();
  const seenTrackers = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const records: Prisma.TruckCreateManyInput[] = [];

  for (const row of sheet.rows) {
    const errors = [...row.baseErrors];
    const v = row.values;
    const plateNumber = v.plateNumber.toUpperCase().replace(/\s+/g, " ").trim();
    if (!v.plateNumber) errors.push("Plate number is required.");
    else if (plateNumber.length < 3 || plateNumber.length > 20) errors.push("Plate number must be 3 to 20 characters.");
    const trackerId = optionalText(v.trackerId, "Tracker ID", errors);
    const make = optionalText(v.make, "Make", errors);
    const model = optionalText(v.model, "Model", errors);
    const year = optionalWhole(v.year, "Year", 2100, errors, 1980);
    let fuelType = "Diesel";
    if (v.fuelType) {
      if (v.fuelType.length > 30) errors.push("Fuel type must be 30 characters or fewer.");
      else fuelType = v.fuelType;
    }
    const odometerKm = optionalWhole(v.odometerKm, "Odometer", 5_000_000, errors) ?? 0;
    const status = enumOrDefault<TruckStatus>(v.status, TRUCK_STATUSES, "Status", "AVAILABLE", errors);
    const notes = optionalText(v.notes, "Notes", errors);

    if (plateNumber) {
      const key = plateNumber.toLowerCase();
      if (existingPlates.has(key)) errors.push("A truck with that plate number already exists.");
      if (seenPlates.has(key)) errors.push("Duplicate plate number in this file.");
    }
    if (trackerId) {
      if (existingTrackers.has(trackerId)) errors.push("Another truck already uses that tracker ID.");
      if (seenTrackers.has(trackerId)) errors.push("Duplicate tracker ID in this file.");
    }

    if (errors.length === 0 && plateNumber) {
      seenPlates.add(plateNumber.toLowerCase());
      if (trackerId) seenTrackers.add(trackerId);
      records.push({ plateNumber, trackerId, make, model, year, fuelType, odometerKm, status, notes });
    }
    rows.push({ row: row.row, cells: row.cells, errors });
  }
  return { rows, records };
}

async function validateStaff(client: Db, sheet: Sheet): Promise<{ rows: ImportPreviewRow[]; records: Prisma.EmployeeCreateManyInput[] }> {
  const existing = await client.employee.findMany({ select: { fullName: true, phone: true } });
  const existingKeys = new Set(
    existing.flatMap((e) => (e.phone ? [`${e.fullName.toLowerCase()}\u0000${e.phone}`] : [])),
  );
  const seenKeys = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const records: Prisma.EmployeeCreateManyInput[] = [];

  for (const row of sheet.rows) {
    const errors = [...row.baseErrors];
    const v = row.values;
    const fullName = v.fullName;
    if (!fullName) errors.push("Full name is required.");
    else if (fullName.length < 2 || fullName.length > 120) errors.push("Full name must be 2 to 120 characters.");
    const role = enumOrDefault<EmployeeRole>(v.role, EMPLOYEE_ROLES, "Role", "DRIVER", errors);
    const phone = optionalText(v.phone, "Phone", errors);
    const licenceNumber = optionalText(v.licenceNumber, "Licence number", errors);
    const licenceExpiry = optionalDate(v.licenceExpiry, "Licence expiry", errors);
    const baseSalary = optionalWhole(v.baseSalary, "Base salary", 50_000_000, errors) ?? 0;
    const perTripPay = optionalWhole(v.perTripPay, "Pay per trip", 5_000_000, errors) ?? 0;
    if (role !== "DRIVER" && perTripPay > 0) errors.push("Only drivers get pay per trip. Set it to 0 for this role.");
    const hiredAt = optionalDate(v.hiredAt, "Hired on", errors);
    const status = enumOrDefault<EmployeeStatus>(v.status, EMPLOYEE_STATUSES, "Status", "ACTIVE", errors);
    const notes = optionalText(v.notes, "Notes", errors);

    let duplicateKey: string | null = null;
    if (fullName && phone) {
      duplicateKey = `${fullName.toLowerCase()}\u0000${phone}`;
      if (existingKeys.has(duplicateKey)) errors.push("An employee with that name and phone number already exists.");
      if (seenKeys.has(duplicateKey)) errors.push("Duplicate employee in this file.");
    }

    if (errors.length === 0 && fullName) {
      if (duplicateKey) seenKeys.add(duplicateKey);
      records.push({
        fullName,
        role,
        phone,
        licenceNumber,
        licenceExpiry,
        baseSalary,
        perTripPay,
        hiredAt,
        status,
        notes,
      });
    }
    rows.push({ row: row.row, cells: row.cells, errors });
  }
  return { rows, records };
}

async function validateInventory(client: Db, sheet: Sheet): Promise<{ rows: ImportPreviewRow[]; records: PreparedInventory[] }> {
  const existing = await client.inventoryItem.findMany({ select: { name: true, sku: true } });
  const existingNames = new Set(existing.map((i) => i.name.toLowerCase()));
  const existingSkus = new Set(existing.flatMap((i) => (i.sku ? [i.sku.toLowerCase()] : [])));
  const seenNames = new Set<string>();
  const seenSkus = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const records: PreparedInventory[] = [];

  for (const row of sheet.rows) {
    const errors = [...row.baseErrors];
    const v = row.values;
    const name = v.name;
    if (!name) errors.push("Item name is required.");
    else if (name.length < 2 || name.length > 120) errors.push("Item name must be 2 to 120 characters.");
    const sku = optionalText(v.sku, "SKU", errors);
    const category = enumOrDefault<InventoryCategory>(v.category, INVENTORY_CATEGORIES, "Category", "SPARE_PART", errors);
    let unit = "pcs";
    if (v.unit) {
      if (v.unit.length > 20) errors.push("Unit must be 20 characters or fewer.");
      else unit = v.unit;
    }
    const reorderLevel = optionalWhole(v.reorderLevel, "Reorder level", 1_000_000, errors) ?? 0;
    const unitCost = optionalWhole(v.unitCost, "Unit cost", 100_000_000, errors) ?? 0;
    const openingQuantity = optionalWhole(v.openingQuantity, "Opening quantity", 1_000_000, errors) ?? 0;
    const location = optionalText(v.location, "Location", errors);

    const nameKey = name ? name.toLowerCase() : "";
    const skuKey = sku ? sku.toLowerCase() : "";
    if (name) {
      if (existingNames.has(nameKey)) errors.push("An item with that name already exists.");
      if (seenNames.has(nameKey)) errors.push("Duplicate item name in this file.");
    }
    if (sku) {
      if (existingSkus.has(skuKey)) errors.push("That code (SKU) is already used by another item.");
      if (seenSkus.has(skuKey)) errors.push("Duplicate SKU in this file.");
    }

    if (errors.length === 0 && name) {
      seenNames.add(nameKey);
      if (skuKey) seenSkus.add(skuKey);
      records.push({ name, sku, category, unit, reorderLevel, unitCost, location, openingQuantity });
    }
    rows.push({ row: row.row, cells: row.cells, errors });
  }
  return { rows, records };
}

async function validateSheet(client: Db, sheet: Sheet): Promise<ValidationResult> {
  switch (sheet.type) {
    case "customers":
      return validateCustomers(client, sheet);
    case "locations":
      return validateLocations(client, sheet);
    case "rates":
      return validateRates(client, sheet);
    case "trucks":
      return validateTrucks(client, sheet);
    case "staff":
      return validateStaff(client, sheet);
    case "inventory":
      return validateInventory(client, sheet);
  }
}

/** Check a CSV against the current database and report every row, without saving anything. */
export async function previewCsvImport(type: ImportType, csvText: string): Promise<ImportPreview> {
  const def = importDefinition(type);
  const columns = def.columns.map((col) => col.label);
  const read = readSheet(type, csvText);
  if ("fatal" in read) {
    return { type, columns, rows: [], total: 0, valid: 0, invalid: 0, fatal: read.fatal };
  }
  const result = await validateSheet(db, read.sheet);
  const valid = result.rows.filter((row) => row.errors.length === 0).length;
  return {
    type,
    columns,
    rows: result.rows,
    total: result.rows.length,
    valid,
    invalid: result.rows.length - valid,
  };
}

/**
 * Re-check the CSV inside one serializable transaction and create only the valid rows.
 * Invalid rows are skipped and reported by the returned counts.
 */
export async function commitCsvImport(
  type: ImportType,
  csvText: string,
): Promise<{ total: number; imported: number; skipped: number }> {
  const read = readSheet(type, csvText);
  if ("fatal" in read) throw new Error(read.fatal);
  const sheet = read.sheet;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          const validation = await validateSheet(tx, sheet);
          const records = validation.records;
          if (records.length > 0) {
            switch (type) {
              case "customers":
                await tx.customer.createMany({ data: records as Prisma.CustomerCreateManyInput[] });
                break;
              case "locations":
                await tx.location.createMany({ data: records as Prisma.LocationCreateManyInput[] });
                break;
              case "rates":
                await tx.routeRate.createMany({ data: records as Prisma.RouteRateCreateManyInput[] });
                break;
              case "trucks":
                await tx.truck.createMany({ data: records as Prisma.TruckCreateManyInput[] });
                break;
              case "staff":
                await tx.employee.createMany({ data: records as Prisma.EmployeeCreateManyInput[] });
                break;
              case "inventory":
                for (const item of records as PreparedInventory[]) {
                  const { openingQuantity, ...data } = item;
                  const created = await tx.inventoryItem.create({ data: { ...data, quantity: openingQuantity } });
                  if (openingQuantity > 0) {
                    await tx.stockMovement.create({
                      data: {
                        itemId: created.id,
                        type: "ADJUSTMENT",
                        quantity: openingQuantity,
                        unitCost: item.unitCost || null,
                        notes: "Opening stock",
                      },
                    });
                  }
                }
                break;
            }
          }
          const total = validation.rows.length;
          return { total, imported: records.length, skipped: total - records.length };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        if (attempt < 2) continue;
        throw new Error("Another change was being saved at the same time. Please try again.");
      }
      throw error;
    }
  }
  throw new Error("Could not import the file. Please try again.");
}
