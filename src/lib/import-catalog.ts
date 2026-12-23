import { toCsv } from "@/lib/csv";

export const IMPORT_TYPES = ["customers", "locations", "rates", "trucks", "staff", "inventory"] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

export const MAX_IMPORT_ROWS = 300;
export const MAX_IMPORT_BYTES = 1024 * 1024;

export type ImportColumn = {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
  aliases?: string[];
};

export type ImportDefinition = {
  type: ImportType;
  label: string;
  icon: string;
  description: string;
  listHref: string;
  columns: ImportColumn[];
  example: string[];
};

export const IMPORT_DEFINITIONS: ImportDefinition[] = [
  {
    type: "customers",
    label: "Customers",
    icon: "buildings",
    description: "Shipping lines, container depots and clearing agents you invoice.",
    listHref: "/customers",
    columns: [
      { key: "name", label: "Customer name", required: true, aliases: ["Name"], hint: "At least 2 characters; names must be unique." },
      { key: "type", label: "Type", required: true, hint: "SHIPPING_LINE, CONTAINER_DEPOT or CLEARING_AGENT (plain words like \"Shipping line\" also work)." },
      { key: "contactPerson", label: "Contact person", hint: "Optional." },
      { key: "phone", label: "Phone", hint: "Optional. 07xx, 06xx or +255…" },
      { key: "email", label: "Email", hint: "Optional. Must be a valid email address." },
      { key: "tin", label: "TIN", hint: "Optional tax identification number." },
      { key: "address", label: "Address", hint: "Optional." },
      { key: "billingCycle", label: "Billing cycle", hint: "PER_JOB, WEEKLY or MONTHLY. Default: MONTHLY." },
      { key: "paymentTermsDays", label: "Payment terms days", aliases: ["Payment terms"], hint: "Whole days, 0–365. Default: 30." },
    ],
    example: [
      "Example Shipping Line Ltd",
      "SHIPPING_LINE",
      "Jane Doe",
      "+255700000000",
      "accounts@example.co.tz",
      "123-456-789",
      "Upanga, Dar es Salaam",
      "MONTHLY",
      "30",
    ],
  },
  {
    type: "locations",
    label: "Locations",
    icon: "map-pin",
    description: "Ports, depots, ICDs, CFS and yards used as job pick-up and drop-off points.",
    listHref: "/locations",
    columns: [
      { key: "name", label: "Location name", required: true, aliases: ["Name"], hint: "At least 2 characters; names must be unique." },
      { key: "type", label: "Type", hint: "PORT, DEPOT, ICD, CFS, YARD or OTHER. Default: DEPOT." },
      { key: "area", label: "Area", hint: "Optional area or district." },
      { key: "latitude", label: "Latitude", hint: "Optional; enter both latitude and longitude, e.g. -6.8327." },
      { key: "longitude", label: "Longitude", hint: "Optional; enter both latitude and longitude, e.g. 39.2925." },
    ],
    example: ["Example Depot", "DEPOT", "Kurasini", "-6.8553", "39.2840"],
  },
  {
    type: "rates",
    label: "Route rates",
    icon: "path",
    description: "Fixed prices per route and container size. Import locations and customers first.",
    listHref: "/rates",
    columns: [
      { key: "from", label: "From location", required: true, aliases: ["From", "Pickup"], hint: "Must match an existing location name." },
      { key: "to", label: "To location", required: true, aliases: ["To", "Dropoff"], hint: "Must match an existing location name, different from the first." },
      { key: "containerSize", label: "Container size", required: true, aliases: ["Size"], hint: "20ft or 40ft (FT20 / FT40 also work)." },
      { key: "price", label: "Price", required: true, aliases: ["Price (TZS)"], hint: "Whole shillings, more than 0. Commas are allowed." },
      { key: "customer", label: "Customer", aliases: ["Customer name"], hint: "Optional. Leave blank for a standard rate; otherwise match an existing customer name." },
      { key: "effectiveFrom", label: "Effective from", aliases: ["Effective date"], hint: "Optional date yyyy-mm-dd." },
    ],
    example: ["Example Depot", "Example Port", "20ft", "150000", "", "2026-01-01"],
  },
  {
    type: "trucks",
    label: "Trucks",
    icon: "truck",
    description: "Your fleet: plate numbers, makes, odometer readings and statuses.",
    listHref: "/trucks",
    columns: [
      { key: "plateNumber", label: "Plate number", required: true, aliases: ["Plate"], hint: "Unique. Spaces are tidied and letters capitalised." },
      { key: "trackerId", label: "Tracker ID", hint: "Optional GPS device ID; must be unique." },
      { key: "make", label: "Make", hint: "Optional, e.g. Scania." },
      { key: "model", label: "Model", hint: "Optional." },
      { key: "year", label: "Year", hint: "Optional year, 1980 or later." },
      { key: "fuelType", label: "Fuel type", hint: "Default: Diesel." },
      { key: "odometerKm", label: "Odometer", aliases: ["Odometer (km)", "Odometer km"], hint: "Whole kilometres. Default: 0." },
      { key: "status", label: "Status", hint: "AVAILABLE, MAINTENANCE or INACTIVE. Default: AVAILABLE." },
      { key: "notes", label: "Notes", hint: "Optional." },
    ],
    example: ["T 123 ABC", "", "Scania", "R500", "2020", "Diesel", "150000", "AVAILABLE", ""],
  },
  {
    type: "staff",
    label: "Drivers & staff",
    icon: "users-three",
    description: "Drivers, turnboys, mechanics and office team, including salary and trip pay.",
    listHref: "/staff",
    columns: [
      { key: "fullName", label: "Full name", required: true, aliases: ["Name"], hint: "At least 2 characters." },
      { key: "role", label: "Role", hint: "DRIVER, TURNBOY, MECHANIC, OFFICE or OTHER. Default: DRIVER." },
      { key: "phone", label: "Phone", hint: "Optional." },
      { key: "licenceNumber", label: "Licence number", hint: "Optional." },
      { key: "licenceExpiry", label: "Licence expiry", hint: "Optional date yyyy-mm-dd." },
      { key: "baseSalary", label: "Base salary", hint: "Whole shillings. Default: 0." },
      { key: "perTripPay", label: "Pay per trip", hint: "Whole shillings; only for drivers. Default: 0." },
      { key: "hiredAt", label: "Hired on", aliases: ["Hire date"], hint: "Optional date yyyy-mm-dd." },
      { key: "status", label: "Status", hint: "ACTIVE, ON_LEAVE or TERMINATED. Default: ACTIVE." },
      { key: "notes", label: "Notes", hint: "Optional." },
    ],
    example: ["Example Driver", "DRIVER", "+255700000001", "DL-001", "2028-12-31", "450000", "15000", "2024-01-15", "ACTIVE", ""],
  },
  {
    type: "inventory",
    label: "Inventory",
    icon: "cube",
    description: "Tyres, oils, spare parts and tools with opening stock and unit costs.",
    listHref: "/inventory",
    columns: [
      { key: "name", label: "Item name", required: true, aliases: ["Name"], hint: "At least 2 characters; item names must be unique." },
      { key: "sku", label: "SKU", aliases: ["Code"], hint: "Optional code; must be unique if given." },
      { key: "category", label: "Category", hint: "TYRE, OIL_LUBRICANT, SPARE_PART, TOOL or OTHER. Default: SPARE_PART." },
      { key: "unit", label: "Unit", hint: "Default: pcs." },
      { key: "reorderLevel", label: "Reorder level", hint: "Whole number. Default: 0." },
      { key: "unitCost", label: "Unit cost", hint: "Whole shillings. Default: 0." },
      { key: "openingQuantity", label: "Opening quantity", aliases: ["Quantity"], hint: "Whole number added as opening stock. Default: 0." },
      { key: "location", label: "Location", hint: "Optional storage location." },
    ],
    example: ["Example Tyre 295/80R22.5", "TYR-001", "TYRE", "pcs", "4", "350000", "8", "Store A"],
  },
];

const byType = new Map(IMPORT_DEFINITIONS.map((d) => [d.type, d]));

export function isImportType(value: string): value is ImportType {
  return (IMPORT_TYPES as readonly string[]).includes(value);
}

export function importDefinition(type: ImportType): ImportDefinition {
  return byType.get(type)!;
}

/** Header row in the same order as the import columns, plus one example data row. */
export function templateCsv(type: ImportType): string {
  const def = importDefinition(type);
  return toCsv([def.columns.map((c) => c.label), def.example]);
}

export type ImportPreviewRow = {
  row: number;
  cells: string[];
  errors: string[];
};

export type ImportPreview = {
  type: ImportType;
  columns: string[];
  rows: ImportPreviewRow[];
  total: number;
  valid: number;
  invalid: number;
  fatal?: string;
};
