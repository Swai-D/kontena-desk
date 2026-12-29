/**
 * Rich demo data for local development: one year of haulage operations.
 *
 * Everything here is SAMPLE data: invented customers, plates, people and prices.
 * Replace the route rates with your real rate card before using the system.
 *
 *   npm run db:seed
 *
 * The seed is deterministic and can be re-run safely. It clears business data
 * (customers, fleet, jobs, invoices, expenses, payroll, stock) but keeps Users,
 * Sessions, AI settings and audit history. It refuses to run in production.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma, type AttendanceStatus, type InventoryCategory, type InvoiceStatus, type JobStatus, type PaymentMethod } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed demo data in production.");
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const DAY_MS = 86_400_000;
const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Small deterministic PRNG so the demo data is the same on every run.
let state = 20260101;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const roundAmount = (min: number, max: number, step = 1000) => roundTo(min + rand() * (max - min), step);
const chance = (p: number) => rand() < p;
const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
function weightedPick<T>(items: readonly T[], weight: (item: T) => number): T {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let roll = rand() * total;
  for (const item of items) {
    roll -= weight(item);
    if (roll <= 0) return item;
  }
  return items[items.length - 1]!;
}

// Dates are built from the Dar es Salaam calendar day so reports and alerts line up in East Africa Time.
const NOW = new Date();
const darDate = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date(d));
const TODAY = darDate(NOW);
const todayStart = new Date(`${TODAY}T00:00:00+03:00`);
const elapsedTodayMs = Math.max(0, NOW.getTime() - todayStart.getTime());
const keyToUtc = (key: string) => new Date(`${key}T00:00:00.000Z`);
const shiftKey = (key: string, days: number) => {
  const d = keyToUtc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const dayAgoKey = (offset: number) => shiftKey(TODAY, -offset);
const invDayAgoKey = (offset: number) => shiftKey(TODAY, offset);
const darMonthOf = (d: Date | string) => darDate(d).slice(0, 7);
const dayDiff = (laterKey: string, earlierKey: string) => Math.round((keyToUtc(laterKey).getTime() - keyToUtc(earlierKey).getTime()) / DAY_MS);
const dateAt = (key: string, hour = 10, minute = 0) => new Date(`${key}T${pad(hour)}:${pad(minute)}:00+03:00`);
const ago = (offset: number, hour = 9, minute = 0) => dateAt(dayAgoKey(offset), hour, minute);
/** A timestamp on a past calendar day, safe for "today" even if the seed runs early in the morning. */
const pastAt = (key: string, hour = 10, minute = 0) => {
  const d = dateAt(key, hour, minute);
  if (key < TODAY) return d;
  if (key === TODAY) {
    const latest = new Date(Math.max(todayStart.getTime(), NOW.getTime() - 60_000));
    return d < latest ? d : latest;
  }
  return d;
};
const pastAgo = (offset: number, hour = 10, minute = 0) => pastAt(dayAgoKey(offset), hour, minute);
const attendanceDate = (offset: number) => keyToUtc(dayAgoKey(offset));
const monthKeyMonthsBack = (back: number) => {
  const [y, m] = TODAY.slice(0, 7).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};
const monthEndDay = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam" }).format(dateAt(`${month}-15`, 12));
const todayFraction = (fraction: number) =>
  new Date(todayStart.getTime() + elapsedTodayMs * Math.min(1, Math.max(0, fraction)));

const CURRENT_MONTH = TODAY.slice(0, 7);
const HISTORY_DAYS = 365;
const UNINVOICED_RECENT_DAYS = 8;

type Size = "FT20" | "FT40";
type PaymentProfile = "good" | "average" | "slow" | "bad";
type TruckStatus = "AVAILABLE" | "ON_JOB" | "MAINTENANCE" | "INACTIVE";
type CustomerTypeValue = "SHIPPING_LINE" | "CONTAINER_DEPOT" | "CLEARING_AGENT";

const docTypeLabels: Record<string, string> = {
  INSURANCE: "Insurance",
  ROAD_LICENCE: "Road licence",
  INSPECTION: "Inspection",
  LATRA_LICENCE: "LATRA licence",
  OTHER: "Other document",
};

async function insertChunks<T>(rows: T[], save: (chunk: T[]) => Promise<unknown>, size = 400) {
  for (let i = 0; i < rows.length; i += size) await save(rows.slice(i, i + size));
}

async function main() {
  // ── Wipe business data in dependency order so the seed can be re-run ──
  // Credit notes must go before invoices, and expenses before jobs/payroll/trucks.
  await db.stockMovement.deleteMany();
  await db.paymentReminder.deleteMany();
  await db.creditNote.deleteMany();
  await db.payment.deleteMany();
  await db.expense.deleteMany();
  await db.trailerRentPayment.deleteMany();
  await db.job.deleteMany();
  await db.trailer.deleteMany();
  await db.trailerOwner.deleteMany();
  await db.invoice.deleteMany();
  await db.payrollEntry.deleteMany();
  await db.attendance.deleteMany();
  await db.serviceRecord.deleteMany();
  await db.truckDocument.deleteMany();
  await db.routeRate.deleteMany();
  await db.inventoryItem.deleteMany();
  await db.employee.deleteMany();
  await db.truck.deleteMany();
  await db.customer.deleteMany();
  await db.location.deleteMany();

  let expenseSeq = 0;
  const expenses: Prisma.ExpenseCreateManyInput[] = [];
  function addExpense(input: Omit<Prisma.ExpenseCreateManyInput, "id" | "createdAt"> & { createdAt?: Date }): string {
    const id = `exp-${pad(++expenseSeq, 5)}`;
    const date = input.date instanceof Date ? input.date : new Date(input.date!);
    expenses.push({ ...input, id, createdAt: input.createdAt ?? date });
    return id;
  }

  // ── Locations: ports, ICDs, depots, CFS and yards around Dar es Salaam ──
  const locationDefs: [string, string, "PORT" | "DEPOT" | "ICD" | "CFS" | "YARD", number, number][] = [
    ["Dar es Salaam Port", "Kurasini", "PORT", -6.8327, 39.2925],
    ["Kurasini Depot", "Kurasini", "DEPOT", -6.8553, 39.284],
    ["Ubungo ICD", "Ubungo", "ICD", -6.7906, 39.2101],
    ["Vingunguti Yard", "Ilala", "YARD", -6.838, 39.236],
    ["Mbezi CFS", "Kinondoni", "CFS", -6.7372, 39.2201],
    ["Gongo la Mboto Depot", "Ilala", "DEPOT", -6.8781, 39.1612],
    ["Kigamboni Yard", "Kigamboni", "YARD", -6.837, 39.31],
    ["Kurasini CFS", "Kurasini", "CFS", -6.842, 39.279],
    ["Tazara ICD", "Tazara", "ICD", -6.856, 39.245],
    ["Tabata Depot", "Tabata", "DEPOT", -6.8205, 39.213],
    ["Mikocheni CFS", "Kinondoni", "CFS", -6.756, 39.265],
    ["Kibaha Yard", "Kibaha", "YARD", -6.7667, 38.9167],
    ["Pugu ICD", "Pugu", "ICD", -6.908, 39.138],
    ["Bagamoyo CFS", "Bagamoyo", "CFS", -6.442, 38.901],
    ["Kisarawe Yard", "Kisarawe", "YARD", -6.948, 39.078],
  ];
  const locationRows: Prisma.LocationCreateManyInput[] = locationDefs.map(([name, area, type, latitude, longitude], i) => ({
    id: `loc-${pad(i + 1)}`,
    name,
    area,
    type,
    latitude,
    longitude,
    isActive: true,
    createdAt: ago(500 + i, 8),
  }));
  const locationByName = new Map(locationRows.map((l) => [l.name!, l]));
  const locId = (name: string) => {
    const loc = locationByName.get(name);
    if (!loc) throw new Error(`Unknown location ${name}`);
    return loc.id!;
  };

  // ── Customers: 120 fictional businesses across all three types ──
  const shippingNames = [
    "Bahari Lines Limited",
    "Kilwa Shipping Co. Ltd",
    "Zanzibar Star Line",
    "Eastwind Shipping Tanzania",
    "Pwani Ocean Carriers",
    "Tanga Bay Shipping",
    "Mafia Island Freight",
    "Coral Sea Lines",
    "Rufiji Shipping Agency",
    "Tanzania Coastal Lines",
    "Simba Shipping Ltd",
    "Lake Nyasa Freight",
    "Serengeti Cargo Line",
    "Mombasa Star Shipping",
    "Indian Ocean Lines Tanzania",
    "Mwamba Shipping Co",
    "Kaskazi Maritime Ltd",
    "Zuberi Shipping Line",
  ];
  const depotNames = [
    "Kurasini Container Depot",
    "Ubungo Dry Port & Depot",
    "Vingunguti Empty Depot",
    "Gongo la Mboto Container Yard",
    "Mbezi Logistics Depot",
    "Tazara Container Terminal",
    "Tabata Empty Yard",
    "Pugu Dry Port",
    "Mikocheni Container Depot",
    "Kigamboni Storage Yard",
    "Kisarawe Depot Ltd",
    "Kibaha Container Depot",
    "Kurasini CFS & Depot",
    "Bandari Empty Container Yard",
    "Mtoni Container Depot",
    "Masaki Freight Yard",
    "Segerea Container Depot",
    "Buguruni Empty Yard",
    "Kipawa Dry Port",
    "Mbagala Container Depot",
    "Charambe Container Yard",
    "Mjimwema Depot",
    "Kigogo Depot",
    "Tabata Relocation Yard",
    "Temeke Container Depot",
    "Ilala Empty Container Yard",
    "Mwananyamala Storage",
    "Kawe Container Yard",
    "Pugu Empty Depot",
    "Kibaha Logistics Yard",
  ];
  const agentFirst = [
    "Amani", "Baraka", "Neema", "Upendo", "Tumaini", "Faraja", "Imani", "Nuru", "Zawadi", "Kipepeo",
    "Simba", "Twiga", "Kifaru", "Kasuku", "Jua", "Mwezi", "Nyota", "Pwani", "Mlima", "Mto",
    "Ziwa", "Soko", "Reli", "Ndege", "Meli", "Safari", "Mzigo", "Sheli", "Forodha", "Ushuru",
    "Mpakani", "Kariakoo", "Kurasini", "Tazara", "Ubungo", "Mbezi", "Tabata", "Segerea", "Buguruni", "Temeke",
    "Ilala", "Kinondoni", "Kigamboni", "Mikocheni", "Sinza", "Mbagala", "Mtoni", "Kawe", "Pugu", "Kibaha",
    "Kisarawe", "Vikindu", "Bunju", "Tegeta", "Goba", "Mkuranga",
  ];
  const agentSuffix = [
    "Clearance & Forwarding", "Clearing Agency", "Logistics & Clearing", "Freight Services",
    "Cargo Clearing", "Customs Agents", "Import & Export", "Shipping & Clearing",
  ];
  const agentNames: string[] = [];
  for (let i = 0; i < 72; i++) {
    const first = agentFirst[i % agentFirst.length]!;
    const suffix = agentSuffix[(i < agentFirst.length ? i : i + 3) % agentSuffix.length]!;
    agentNames.push(i < agentFirst.length ? `${first} ${suffix}` : `${first} ${suffix} (T) Ltd`);
  }
  const customerNames: { name: string; type: CustomerTypeValue }[] = [
    ...shippingNames.map((name) => ({ name, type: "SHIPPING_LINE" as const })),
    ...depotNames.map((name) => ({ name, type: "CONTAINER_DEPOT" as const })),
    ...agentNames.map((name) => ({ name, type: "CLEARING_AGENT" as const })),
  ];
  if (customerNames.length !== 120 || new Set(customerNames.map((c) => c.name)).size !== 120) {
    throw new Error("Customer name list must contain 120 unique names.");
  }

  const contactFirst = ["Amina", "Joseph", "Fatuma", "Peter", "Neema", "Hamisi", "Grace", "Emmanuel", "Zainabu", "Daniel", "Rehema", "Moses", "Salma", "Michael", "Halima", "David", "Asha", "John", "Mariam", "Elia"];
  const contactLast = ["Mkwawa", "Mwinyi", "Kessy", "Mwanri", "Msigwa", "Ngoma", "Msumi", "Mwenda", "Sanga", "Kweka", "Masawe", "Mtega", "Mlyuka", "Mushi", "Mkumbo", "Mwita", "Mwaipopo", "Mgeni", "Mbwana", "Mwamba"];
  const contactArea = ["Kurasini", "Ilala", "Kinondoni", "Ubungo", "Temeke", "Kigamboni", "Mbezi", "Tabata", "Upanga", "Mikocheni", "Kariakoo", "Masaki"];
  const emailDomains = ["bahari.co.tz", "pwani-logistics.co.tz", "bandari-tz.com", "kariakoo-trade.co.tz", "harbourlink.co.tz", "mzigo.co.tz", "tanzania-freight.co.tz", "eastport.co.tz"];
  const inactiveOffsets: Record<number, number> = { 15: 90, 42: 55, 67: 140, 88: 35, 101: 165, 110: 75, 114: 210, 118: 25 };

  type CustomerSeed = {
    id: string;
    name: string;
    type: CustomerTypeValue;
    weight: number;
    profile: PaymentProfile;
    inactiveAtOffset: number | null;
    row: Prisma.CustomerCreateManyInput;
  };
  const customers: CustomerSeed[] = customerNames.map((def, i) => {
    const inactiveAtOffset = inactiveOffsets[i] ?? null;
    const isActive = inactiveAtOffset === null;
    const contactPerson = `${pick(contactFirst)} ${pick(contactLast)}`;
    const contactSlug = slug(contactPerson);
    let billingCycle: "PER_JOB" | "WEEKLY" | "MONTHLY";
    if (def.type === "SHIPPING_LINE") billingCycle = i < 16 ? "MONTHLY" : "WEEKLY";
    else if (def.type === "CONTAINER_DEPOT") {
      const j = i - 18;
      billingCycle = j < 16 ? "WEEKLY" : j < 28 ? "MONTHLY" : "PER_JOB";
    } else {
      const j = i - 48;
      billingCycle = j < 32 ? "MONTHLY" : j < 58 ? "WEEKLY" : "PER_JOB";
    }
    const termsRoll = rand();
    const paymentTermsDays =
      billingCycle === "PER_JOB" ? (termsRoll < 0.6 ? 7 : termsRoll < 0.9 ? 14 : 0)
        : billingCycle === "WEEKLY" ? (termsRoll < 0.5 ? 7 : termsRoll < 0.85 ? 14 : 21)
          : (termsRoll < 0.35 ? 14 : termsRoll < 0.75 ? 30 : termsRoll < 0.92 ? 45 : 60);
    const profileRoll = rand();
    let profile: PaymentProfile;
    if (def.type === "SHIPPING_LINE") profile = profileRoll < 0.68 ? "good" : profileRoll < 0.9 ? "average" : profileRoll < 0.97 ? "slow" : "bad";
    else if (def.type === "CONTAINER_DEPOT") profile = profileRoll < 0.42 ? "good" : profileRoll < 0.76 ? "average" : profileRoll < 0.93 ? "slow" : "bad";
    else profile = profileRoll < 0.46 ? "good" : profileRoll < 0.75 ? "average" : profileRoll < 0.92 ? "slow" : "bad";
    let weight: number;
    if (def.type === "SHIPPING_LINE") weight = i < 6 ? int(9, 13) : int(3, 8);
    else if (def.type === "CONTAINER_DEPOT") weight = i < 26 ? int(3, 8) : int(2, 5);
    else weight = chance(0.22) ? int(4, 8) : int(1, 4);
    const id = `cus-${pad(i + 1, 3)}`;
    const createdAt = ago(int(430, 900), int(8, 17), int(0, 50));
    const updatedAt = inactiveAtOffset === null ? ago(int(0, 120), 15) : ago(inactiveAtOffset, 16);
    const row: Prisma.CustomerCreateManyInput = {
      id,
      name: def.name,
      type: def.type,
      contactPerson,
      phone: `+255 7${int(10, 89)} ${pad(int(100, 999), 3)} ${pad(int(100, 999), 3)}`,
      email: `${contactSlug}@${pick(emailDomains)}`,
      tin: `${int(100, 199)}-${int(100, 999)}-${int(100, 999)}-${int(10, 99)}`,
      address: `${int(5, 180)} ${pick(["Nyerere Road", "Mandela Road", "Kariakoo Street", "Bandari Road", "Kilwa Road", "Bagamoyo Road", "Samora Avenue"])}, ${pick(contactArea)}`,
      billingCycle,
      paymentTermsDays,
      isActive,
      createdAt,
      updatedAt,
    };
    return { id, name: def.name, type: def.type, weight, profile, inactiveAtOffset, row };
  });
  const customerById = new Map(customers.map((c) => [c.id, c]));
  const customerRows = customers.map((c) => c.row);

  // ── Route rate card (SAMPLE TZS prices), both directions and customer overrides ──
  type RouteDef = { fromId: string; toId: string; from: string; to: string; p20: number; p40: number; weight: number };
  const routeDefs: [string, string, number, number, number][] = [
    ["Dar es Salaam Port", "Kurasini Depot", 95_000, 135_000, 10],
    ["Dar es Salaam Port", "Ubungo ICD", 175_000, 250_000, 9],
    ["Dar es Salaam Port", "Vingunguti Yard", 150_000, 215_000, 7],
    ["Dar es Salaam Port", "Mbezi CFS", 220_000, 310_000, 6],
    ["Dar es Salaam Port", "Gongo la Mboto Depot", 170_000, 245_000, 5],
    ["Dar es Salaam Port", "Kigamboni Yard", 140_000, 200_000, 4],
    ["Dar es Salaam Port", "Kurasini CFS", 75_000, 110_000, 6],
    ["Dar es Salaam Port", "Tazara ICD", 160_000, 230_000, 5],
    ["Dar es Salaam Port", "Tabata Depot", 145_000, 210_000, 5],
    ["Dar es Salaam Port", "Mikocheni CFS", 190_000, 270_000, 4],
    ["Dar es Salaam Port", "Kibaha Yard", 285_000, 405_000, 3],
    ["Dar es Salaam Port", "Pugu ICD", 175_000, 250_000, 4],
    ["Dar es Salaam Port", "Bagamoyo CFS", 320_000, 460_000, 2],
    ["Kurasini Depot", "Dar es Salaam Port", 85_000, 120_000, 6],
    ["Ubungo ICD", "Dar es Salaam Port", 160_000, 230_000, 5],
    ["Vingunguti Yard", "Dar es Salaam Port", 135_000, 195_000, 3],
    ["Mbezi CFS", "Dar es Salaam Port", 200_000, 285_000, 3],
    ["Gongo la Mboto Depot", "Dar es Salaam Port", 155_000, 225_000, 2],
    ["Kigamboni Yard", "Dar es Salaam Port", 130_000, 185_000, 2],
    ["Kurasini CFS", "Dar es Salaam Port", 70_000, 100_000, 3],
    ["Tazara ICD", "Dar es Salaam Port", 145_000, 210_000, 2],
    ["Tabata Depot", "Dar es Salaam Port", 130_000, 190_000, 2],
    ["Mikocheni CFS", "Dar es Salaam Port", 175_000, 250_000, 2],
    ["Kibaha Yard", "Dar es Salaam Port", 260_000, 375_000, 1],
    ["Pugu ICD", "Dar es Salaam Port", 160_000, 230_000, 2],
    ["Bagamoyo CFS", "Dar es Salaam Port", 290_000, 420_000, 1],
    ["Kurasini Depot", "Ubungo ICD", 170_000, 240_000, 5],
    ["Ubungo ICD", "Kurasini Depot", 155_000, 220_000, 4],
    ["Kurasini Depot", "Mbezi CFS", 200_000, 285_000, 4],
    ["Mbezi CFS", "Kurasini Depot", 180_000, 260_000, 3],
    ["Kurasini Depot", "Tazara ICD", 95_000, 135_000, 4],
    ["Tazara ICD", "Kurasini Depot", 85_000, 120_000, 3],
    ["Kurasini Depot", "Tabata Depot", 130_000, 185_000, 3],
    ["Tabata Depot", "Kurasini Depot", 115_000, 165_000, 2],
    ["Ubungo ICD", "Mbezi CFS", 90_000, 130_000, 4],
    ["Mbezi CFS", "Ubungo ICD", 80_000, 115_000, 3],
    ["Ubungo ICD", "Mikocheni CFS", 85_000, 120_000, 3],
    ["Mikocheni CFS", "Ubungo ICD", 75_000, 110_000, 2],
    ["Ubungo ICD", "Kibaha Yard", 190_000, 270_000, 2],
    ["Kibaha Yard", "Ubungo ICD", 175_000, 245_000, 1],
    ["Tazara ICD", "Pugu ICD", 100_000, 145_000, 3],
    ["Pugu ICD", "Tazara ICD", 90_000, 130_000, 2],
    ["Kurasini CFS", "Kigamboni Yard", 160_000, 225_000, 2],
    ["Kigamboni Yard", "Kurasini CFS", 145_000, 205_000, 1],
    ["Vingunguti Yard", "Gongo la Mboto Depot", 120_000, 175_000, 3],
    ["Gongo la Mboto Depot", "Vingunguti Yard", 110_000, 155_000, 2],
    ["Pugu ICD", "Kisarawe Yard", 85_000, 120_000, 2],
    ["Kisarawe Yard", "Pugu ICD", 75_000, 110_000, 1],
    ["Mbezi CFS", "Kibaha Yard", 165_000, 235_000, 2],
    ["Kibaha Yard", "Mbezi CFS", 150_000, 215_000, 1],
  ];
  const routes: RouteDef[] = routeDefs.map(([from, to, p20, p40, weight]) => ({
    fromId: locId(from),
    toId: locId(to),
    from,
    to,
    p20,
    p40,
    weight,
  }));
  const rateRows: Prisma.RouteRateCreateManyInput[] = [];
  const generalPrice = new Map<string, number>();
  let rateSeq = 0;
  const priceKey = (fromId: string, toId: string, size: Size, customerId: string | null) =>
    `${customerId ?? "standard"}|${fromId}|${toId}|${size}`;
  for (const route of routes) {
    for (const size of ["FT20", "FT40"] as const) {
      const price = size === "FT20" ? route.p20 : route.p40;
      generalPrice.set(priceKey(route.fromId, route.toId, size, null), price);
      rateRows.push({
        id: `rate-${pad(++rateSeq, 3)}`,
        fromId: route.fromId,
        toId: route.toId,
        containerSize: size,
        price,
        customerId: null,
        effectiveFrom: ago(410, 8),
        isActive: true,
        createdAt: ago(410, 8),
        updatedAt: ago(410, 8),
      });
    }
  }
  const overridePrice = new Map<string, number>();
  const overrideCustomers = [0, 1, 2, 3, 4, 18, 19, 20, 21, 22, 48, 49, 50, 60, 72, 84];
  for (let n = 0; n < overrideCustomers.length; n++) {
    const customer = customers[overrideCustomers[n]!]!;
    const selected = [routes[(n * 3) % 13]!, routes[(n * 3 + 7) % 27]!, routes[27 + (n % 14)]!];
    for (const route of selected) {
      const discount = 0.90 + (n % 5) * 0.015;
      for (const size of ["FT20", "FT40"] as const) {
        const base = size === "FT20" ? route.p20 : route.p40;
        const price = roundTo(base * discount, 5_000);
        overridePrice.set(priceKey(route.fromId, route.toId, size, customer.id), price);
        rateRows.push({
          id: `rate-${pad(++rateSeq, 3)}`,
          fromId: route.fromId,
          toId: route.toId,
          containerSize: size,
          price,
          customerId: customer.id,
          effectiveFrom: ago(395, 9),
          isActive: true,
          createdAt: ago(395, 9),
          updatedAt: ago(395, 9),
        });
      }
    }
  }
  // A handful of old, switched-off customer rates so the rates page shows inactive history too.
  for (let n = 0; n < 5; n++) {
    const customer = customers[(n * 17 + 5) % 112]!;
    const route = routes[n * 5]!;
    rateRows.push({
      id: `rate-${pad(++rateSeq, 3)}`,
      fromId: route.fromId,
      toId: route.toId,
      containerSize: n % 2 === 0 ? "FT20" : "FT40",
      price: roundTo((n % 2 === 0 ? route.p20 : route.p40) * 0.85, 5_000),
      customerId: customer.id,
      effectiveFrom: ago(700, 9),
      isActive: false,
      createdAt: ago(700, 9),
      updatedAt: ago(350, 9),
    });
  }

  // ── Fleet: 26 trucks (11 on jobs today, 11 available, 2 in maintenance, 2 inactive) ──
  const truckPlates = [
    "T 148 DKA", "T 219 EBG", "T 305 JKL", "T 412 MNP", "T 558 RST", "T 631 UVW", "T 704 ACD",
    "T 819 BFH", "T 923 CKM", "T 137 DFN", "T 248 EGP", "T 362 FLR", "T 475 GMV", "T 582 HRW",
    "T 691 JTX", "T 712 KAX", "T 835 LBY", "T 947 MCZ", "T 158 NDE", "T 273 PFG", "T 386 RHJ",
    "T 409 SKL", "T 524 TPM", "T 638 VBN", "T 751 WDR", "T 866 XFS",
  ];
  const truckModels: [string, string, number][] = [
    ["HOWO", "A7 6x4", 2019], ["Shacman", "X3000 6x4", 2020], ["Isuzu", "Giga FVZ", 2018],
    ["FAW", "J6P 6x4", 2020], ["Volvo", "FH 440", 2017], ["Scania", "R450", 2019],
    ["MAN", "TGS 33.440", 2018], ["Mercedes-Benz", "Actros 2640", 2021], ["Tata", "Prima 4928.S", 2020],
    ["Sinotruk", "Sitrak C7H", 2022], ["Isuzu", "Giga FXZ", 2016], ["Hino", "700 Series SS", 2019],
    ["HOWO", "T7H 6x4", 2021], ["FAW", "J6P 8x4", 2019], ["Shacman", "H3000", 2018],
    ["Scania", "G410", 2016], ["MAN", "TGS 26.400", 2017], ["Volvo", "FMX 440", 2020],
    ["Mercedes-Benz", "Axor 2640", 2015], ["Sinotruk", "HOWO TX", 2023], ["Tata", "Signa 4825", 2021],
    ["Isuzu", "Giga CYZ", 2017], ["FAW", "Tiger V 6x4", 2018], ["Shacman", "F3000", 2016],
    ["Volvo", "FH 460", 2022], ["Scania", "R500", 2023],
  ];
  type TruckSeed = {
    index: number;
    id: string;
    plateNumber: string;
    status: TruckStatus;
    retireOffset: number | null;
    outOfServiceOffset: number | null;
    stopFuelDay: number;
    startOdo: number;
    finalOdo: number;
  };
  const truckSeeds: TruckSeed[] = truckPlates.map((plate, i) => {
    const status: TruckStatus = i < 11 ? "ON_JOB" : i < 22 ? "AVAILABLE" : i < 24 ? "MAINTENANCE" : "INACTIVE";
    const retireOffset = i === 24 ? 48 : i === 25 ? 96 : null;
    const outOfServiceOffset = i === 22 ? 6 : i === 23 ? 12 : null;
    return {
      index: i,
      id: `trk-${pad(i + 1, 2)}`,
      plateNumber: plate,
      status,
      retireOffset,
      outOfServiceOffset,
      stopFuelDay: retireOffset !== null ? retireOffset + 1 : outOfServiceOffset !== null ? outOfServiceOffset + 1 : 1,
      startOdo: 0,
      finalOdo: 0,
    };
  });
  const stations = [
    "Puma Energy Kurasini", "TotalEnergies Ubungo", "Vivo Energy Mandela", "Oryx Energies Nyerere",
    "Lake Oil Tabata", "Engen Kigamboni", "BP Tazara", "M&P Kipawa", "Sele Oil Mbezi", "Oilcom Gongo",
  ];
  const fuelPayMethods = ["BANK_TRANSFER", "CASH", "MOBILE_MONEY", "CASH", "BANK_TRANSFER"] as const;
  for (const truck of truckSeeds) {
    const [, , year] = truckModels[truck.index]!;
    const kmPerLitre = 2.35 + rand() * 0.75;
    let odo = 78_000 + Math.max(0, 2025 - year) * 22_000 + int(-8_000, 18_000);
    truck.startOdo = odo;
    let day = 360 - int(0, 4);
    while (day >= truck.stopFuelDay) {
      const litres = int(145, 235);
      const km = Math.max(120, Math.round(litres * kmPerLitre * (0.92 + rand() * 0.16)));
      odo += km;
      const pricePerLitre = 2820 + int(-90, 140) + Math.round(Math.sin((360 - day) / 45) * 120);
      const amount = roundTo(litres * pricePerLitre, 100);
      const date = pastAgo(day, int(6, 18), pick([0, 10, 20, 30, 40, 50]));
      addExpense({
        category: "FUEL",
        amount,
        date,
        description: `Diesel fill — ${truck.plateNumber}`,
        paymentMethod: pick(fuelPayMethods),
        receiptRef: `FUEL-${pad(expenseSeq + 1, 5)}`,
        truckId: truck.id,
        station: pick(stations),
        litres,
        odometerKm: odo,
      });
      day -= int(6, 11);
    }
    truck.finalOdo = odo;
  }
  const truckRows: Prisma.TruckCreateManyInput[] = truckSeeds.map((truck) => {
    const [make, model, year] = truckModels[truck.index]!;
    return {
      id: truck.id,
      plateNumber: truck.plateNumber,
      trackerId: truck.status === "INACTIVE" ? null : `GPS-KD-${pad(truck.index + 1, 4)}`,
      make,
      model,
      year,
      fuelType: "Diesel",
      status: truck.status,
      odometerKm: truck.finalOdo,
      notes:
        truck.index === 24 ? "Retired from fleet — awaiting disposal"
          : truck.index === 25 ? "Decommissioned after engine failure"
            : truck.index === 22 ? "In workshop — gearbox repair"
              : truck.index === 23 ? "Bodywork after minor collision"
                : null,
      createdAt: ago(520 + truck.index * 6, 10),
      updatedAt: truck.outOfServiceOffset !== null ? ago(truck.outOfServiceOffset, 14) : NOW,
    };
  });

  // ── Staff: 29 drivers (25 active, 2 on leave, 2 left) plus 10 other employees ──
  const driverNames = [
    "Juma Mkwawa", "Hamisi Mwinyi", "Baraka Mwakyusa", "Emmanuel Kessy", "Rashid Juma",
    "Daudi Mwanri", "Peter Msigwa", "Said Ngoma", "Ally Msumi", "John Mwenda",
    "Yusuf Mwamba", "Shabani Kondo", "Frank Mwakalinga", "Elia Mapesa", "Musa Mwakyami",
    "Iddi Mkwawa", "Boniface Mushi", "Godfrey Mlyuka", "Salum Mkumbo", "Hassan Mwinyi",
    "Charles Mwita", "Kelvin Mushi", "Abdallah Mkwawa", "Method Mwakyusa", "Elias Mwaipopo",
    "Joseph Mnyone", "Zuberi Mkwawa", "Lucas Mwakipesile", "George Mwakyusa",
  ];
  const otherStaff: { name: string; role: "TURNBOY" | "MECHANIC" | "OFFICE" | "OTHER"; baseSalary: number; status: "ACTIVE" | "ON_LEAVE" | "TERMINATED"; leaveSince?: number; terminatedAt?: number; note?: string }[] = [
    { name: "Peter Sanga", role: "MECHANIC", baseSalary: 720_000, status: "ACTIVE" },
    { name: "Mohamed Kalinga", role: "MECHANIC", baseSalary: 680_000, status: "ACTIVE" },
    { name: "Joseph Mbwana", role: "TURNBOY", baseSalary: 380_000, status: "ACTIVE" },
    { name: "Hamad Mgeni", role: "TURNBOY", baseSalary: 380_000, status: "ON_LEAVE", leaveSince: 20, note: "Annual leave" },
    { name: "Grace Mwakalinga", role: "OFFICE", baseSalary: 950_000, status: "ACTIVE", note: "Accountant" },
    { name: "Neema Kweka", role: "OFFICE", baseSalary: 1_450_000, status: "ACTIVE", note: "Operations manager" },
    { name: "Asha Mwinyi", role: "OFFICE", baseSalary: 780_000, status: "ACTIVE", note: "Dispatch supervisor" },
    { name: "Emmanuel Masawe", role: "OFFICE", baseSalary: 650_000, status: "ACTIVE", note: "Store keeper" },
    { name: "Lucy Mtega", role: "OFFICE", baseSalary: 820_000, status: "ACTIVE", note: "HR & administration" },
    { name: "Robert Mkwawa", role: "OFFICE", baseSalary: 700_000, status: "TERMINATED", terminatedAt: 180, note: "Left the company" },
  ];
  type EmployeeSeed = {
    index: number;
    id: string;
    fullName: string;
    role: "DRIVER" | "TURNBOY" | "MECHANIC" | "OFFICE" | "OTHER";
    status: "ACTIVE" | "ON_LEAVE" | "TERMINATED";
    baseSalary: number;
    perTripPay: number;
    licenceNumber: string | null;
    licenceExpiry: Date | null;
    terminationOffset: number | null;
    leaveSinceOffset: number | null;
    row: Prisma.EmployeeCreateManyInput;
  };
  const driverPerTrip = [18_000, 20_000, 22_000, 25_000, 28_000, 30_000, 32_000];
  const employeeSeeds: EmployeeSeed[] = [];
  const buildEmployee = (
    index: number,
    fullName: string,
    role: EmployeeSeed["role"],
    status: EmployeeSeed["status"],
    baseSalary: number,
    perTripPay: number,
    extras: { licenceExpiry?: Date | null; terminationOffset?: number | null; leaveSinceOffset?: number | null; note?: string | null } = {},
  ) => {
    const id = `emp-${pad(index + 1, 2)}`;
    const hireDays = role === "DRIVER" ? 420 + (index % 7) * 90 + int(0, 40) : 500 + (index % 5) * 110 + int(0, 40);
    const hiredAt = ago(hireDays, 9);
    const isDriver = role === "DRIVER";
    const licenceNumber = isDriver ? `TZ-DL-${pad(100_000 + index * 37, 6)}` : null;
    const terminationOffset = extras.terminationOffset ?? null;
    const leaveSinceOffset = extras.leaveSinceOffset ?? null;
    const licenceExpiry = isDriver ? extras.licenceExpiry ?? dateAt(invDayAgoKey(int(65, 700)), 12) : null;
    const updatedAt = terminationOffset !== null ? ago(terminationOffset, 17) : NOW;
    const row: Prisma.EmployeeCreateManyInput = {
      id,
      fullName,
      role,
      phone: `+255 7${int(10, 89)} ${pad(int(100, 999), 3)} ${pad(int(100, 999), 3)}`,
      licenceNumber,
      licenceExpiry,
      baseSalary,
      perTripPay,
      status,
      hiredAt,
      notes: extras.note ?? null,
      createdAt: hiredAt,
      updatedAt,
    };
    employeeSeeds.push({
      index,
      id,
      fullName,
      role,
      status,
      baseSalary,
      perTripPay,
      licenceNumber,
      licenceExpiry,
      terminationOffset,
      leaveSinceOffset,
      row,
    });
  };
  driverNames.forEach((name, i) => {
    const status: EmployeeSeed["status"] = i < 25 ? "ACTIVE" : i < 27 ? "ON_LEAVE" : "TERMINATED";
    let licenceExpiry: Date | null = null;
    if (i === 5) licenceExpiry = dateAt(invDayAgoKey(-9), 12); // expired 9 days ago
    else if (i === 18) licenceExpiry = dateAt(invDayAgoKey(-18), 12); // expired 18 days ago
    else if (i === 2) licenceExpiry = dateAt(invDayAgoKey(14), 12); // expiring soon
    else if (i === 10) licenceExpiry = dateAt(invDayAgoKey(26), 12); // expiring soon
    else if (status !== "ACTIVE") licenceExpiry = dateAt(invDayAgoKey(int(45, 160)), 12);
    buildEmployee(i, name, "DRIVER", status, roundAmount(520_000, 760_000, 10_000), driverPerTrip[i % driverPerTrip.length]!, {
      licenceExpiry,
      terminationOffset: i === 27 ? 130 : i === 28 ? 235 : null,
      leaveSinceOffset: i === 25 ? 28 : i === 26 ? 42 : null,
      note: status === "ON_LEAVE" ? "On leave" : status === "TERMINATED" ? "Left the company" : null,
    });
  });
  otherStaff.forEach((s, j) => {
    const index = driverNames.length + j;
    buildEmployee(index, s.name, s.role, s.status, s.baseSalary, 0, {
      terminationOffset: s.terminatedAt ?? null,
      leaveSinceOffset: s.leaveSince ?? null,
      note: s.note ?? null,
    });
  });
  const employeeRows = employeeSeeds.map((e) => e.row);
  const employeesById = new Map(employeeSeeds.map((e) => [e.id, e]));
  const drivers = employeeSeeds.filter((e) => e.role === "DRIVER");
  const activeDrivers = drivers.filter((e) => e.status === "ACTIVE");

  // ── Truck documents: expired, expiring soon, valid, renewed history and "other" papers ──
  const expiredDocSpec: Record<number, { type: "INSURANCE" | "ROAD_LICENCE" | "INSPECTION" | "LATRA_LICENCE"; daysPast: number }> = {
    8: { type: "INSPECTION", daysPast: 8 },
    13: { type: "INSURANCE", daysPast: 19 },
    20: { type: "LATRA_LICENCE", daysPast: 4 },
  };
  const expiringDocSpec: Record<number, { type: "INSURANCE" | "ROAD_LICENCE" | "INSPECTION" | "LATRA_LICENCE"; daysFuture: number }> = {
    1: { type: "INSURANCE", daysFuture: 18 },
    4: { type: "ROAD_LICENCE", daysFuture: 12 },
    10: { type: "INSPECTION", daysFuture: 25 },
    16: { type: "LATRA_LICENCE", daysFuture: 6 },
  };
  const docRows: Prisma.TruckDocumentCreateManyInput[] = [];
  let docSeq = 0;
  const standardDocTypes = ["INSURANCE", "ROAD_LICENCE", "INSPECTION", "LATRA_LICENCE"] as const;
  const docCost = (type: string) => {
    if (type === "INSURANCE") return roundAmount(1_800_000, 3_200_000, 10_000);
    if (type === "ROAD_LICENCE") return roundAmount(600_000, 1_100_000, 10_000);
    if (type === "INSPECTION") return roundAmount(120_000, 250_000, 10_000);
    if (type === "LATRA_LICENCE") return roundAmount(220_000, 480_000, 10_000);
    return roundAmount(50_000, 260_000, 10_000);
  };
  const addDocument = (
    truck: TruckSeed,
    type: "INSURANCE" | "ROAD_LICENCE" | "INSPECTION" | "LATRA_LICENCE" | "OTHER",
    expiryFuture: number,
    issuedOffset: number,
    extra: { title?: string; notes?: string; charge?: boolean } = {},
  ) => {
    const expiresAt = dateAt(invDayAgoKey(expiryFuture), 12);
    const issuedAt = pastAgo(Math.max(1, issuedOffset), 10);
    const cost = docCost(type);
    const id = `doc-${pad(++docSeq, 4)}`;
    const reference = `${type === "OTHER" ? pick(["PERMIT", "PASS", "CERT"]) : type.slice(0, 3)}-${truck.index + 1}-${pad(docSeq, 4)}`;
    docRows.push({
      id,
      truckId: truck.id,
      type,
      reference,
      issuedAt,
      expiresAt,
      cost,
      notes: extra.notes ?? null,
      createdAt: issuedAt,
    });
    if (extra.charge !== false && issuedOffset <= HISTORY_DAYS && issuedOffset >= 0) {
      addExpense({
        category: "INSURANCE_LICENCE",
        amount: cost,
        date: issuedAt,
        description: `${extra.title ?? docTypeLabels[type]} — ${truck.plateNumber}`,
        paymentMethod: pick(["BANK_TRANSFER", "BANK_TRANSFER", "CASH", "MOBILE_MONEY"]),
        receiptRef: reference,
        truckId: truck.id,
      });
    }
  };
  for (const truck of truckSeeds) {
    for (const type of standardDocTypes) {
      let expiryFuture: number;
      let issuedOffset: number;
      if (truck.status === "INACTIVE") {
        expiryFuture = -int(30, 170);
        issuedOffset = 365 - expiryFuture + int(-5, 5);
      } else if (expiredDocSpec[truck.index]?.type === type) {
        expiryFuture = -expiredDocSpec[truck.index]!.daysPast;
        issuedOffset = 365 - expiryFuture + int(-4, 4);
      } else if (expiringDocSpec[truck.index]?.type === type) {
        expiryFuture = expiringDocSpec[truck.index]!.daysFuture;
        issuedOffset = 365 - expiryFuture + int(-4, 4);
      } else {
        expiryFuture = int(65, 350);
        issuedOffset = 365 - expiryFuture + int(-6, 6);
      }
      addDocument(truck, type, expiryFuture, issuedOffset);
    }
  }
  // Renewals: an older expired copy exists, but the newer document wins in latestDocuments().
  for (const index of [3, 6, 9, 12, 15, 18]) {
    const truck = truckSeeds[index]!;
    const type = index % 2 === 0 ? "INSURANCE" : "ROAD_LICENCE";
    addDocument(truck, type, -int(35, 85), 365 + int(35, 85), { notes: "Previous certificate — superseded by renewal", charge: false });
  }
  // Other papers: port passes and permits, one of them also expiring soon.
  for (const index of [2, 7, 14, 19, 23]) {
    const truck = truckSeeds[index]!;
    const expiryFuture = index === 7 ? 11 : int(45, 240);
    const issuedOffset = 365 - expiryFuture + int(-5, 5);
    addDocument(truck, "OTHER", expiryFuture, issuedOffset, {
      title: index === 7 ? "Port gate pass" : pick(["TASAC permit", "Weighbridge calibration", "Port gate pass"]),
      notes: "Other permit / certificate",
    });
  }

  // ── Maintenance: completed workshop history plus scheduled and overdue jobs ──
  const serviceRows: Prisma.ServiceRecordCreateManyInput[] = [];
  const vendors = ["Kurasini Heavy Garage", "Tabata Diesel Works", "Ubungo Truck Centre", "Mbezi Auto Electrical", "Ilala Tyre & Brake", "Tazara Fleet Workshop"];
  const serviceTemplates: [string, number, number][] = [
    ["Oil & filter change", 180_000, 360_000],
    ["Major service (60,000 km)", 650_000, 1_400_000],
    ["Brake overhaul", 350_000, 800_000],
    ["Clutch replacement", 900_000, 1_800_000],
    ["Injector service", 420_000, 950_000],
    ["Tyre replacement", 500_000, 1_200_000],
    ["Air dryer service", 180_000, 380_000],
    ["Differential service", 380_000, 820_000],
    ["Radiator repair", 220_000, 560_000],
    ["Suspension bushes", 260_000, 620_000],
  ];
  let serviceSeq = 0;
  for (const truck of truckSeeds) {
    const count = 2 + int(0, 2);
    const usedDays = new Set<number>();
    for (let n = 0; n < count; n++) {
      let day = int(18, 345);
      let guard = 0;
      while ((usedDays.has(day) || (truck.retireOffset !== null && day <= truck.retireOffset + 10)) && guard++ < 30) day = int(18, 345);
      usedDays.add(day);
      const [title, minCost, maxCost] = pick(serviceTemplates);
      const cost = roundAmount(minCost, maxCost, 10_000);
      const doneAt = pastAgo(day, int(9, 16), pick([0, 15, 30, 45]));
      const odometerKm = Math.max(truck.startOdo, Math.round(truck.finalOdo - (truck.finalOdo - truck.startOdo) * ((day - 10) / 350)));
      const vendor = pick(vendors);
      const id = `srv-${pad(++serviceSeq, 4)}`;
      serviceRows.push({
        id,
        truckId: truck.id,
        title,
        dueDate: null,
        dueOdometerKm: null,
        doneAt,
        odometerKm,
        cost,
        vendor,
        notes: null,
        createdAt: doneAt,
      });
      addExpense({
        category: "REPAIRS",
        amount: cost,
        date: doneAt,
        description: `Workshop: ${title} — ${truck.plateNumber}`,
        paymentMethod: pick(["BANK_TRANSFER", "BANK_TRANSFER", "CASH", "MOBILE_MONEY"]),
        receiptRef: `SRV-${pad(serviceSeq, 4)}`,
        truckId: truck.id,
      });
    }
  }
  const openServices: { truckIndex: number; title: string; dueDays: number | null; dueKmDelta: number | null; vendor: string; note: string }[] = [
    { truckIndex: 0, title: "Oil & filter change", dueDays: 6, dueKmDelta: 800, vendor: "Kurasini Heavy Garage", note: "Booked with workshop" },
    { truckIndex: 3, title: "Brake inspection", dueDays: -7, dueKmDelta: null, vendor: "Ilala Tyre & Brake", note: "Overdue — driver reported soft pedal" },
    { truckIndex: 6, title: "Major service (60,000 km)", dueDays: 20, dueKmDelta: -250, vendor: "Tabata Diesel Works", note: "Odometer interval reached" },
    { truckIndex: 9, title: "Clutch adjustment", dueDays: 35, dueKmDelta: 5500, vendor: "Ubungo Truck Centre", note: "Monitor clutch travel" },
    { truckIndex: 12, title: "Tyre rotation", dueDays: 14, dueKmDelta: 4500, vendor: "Ilala Tyre & Brake", note: "Rotation due soon" },
    { truckIndex: 17, title: "Air dryer service", dueDays: 50, dueKmDelta: 6500, vendor: "Mbezi Auto Electrical", note: "Scheduled" },
    { truckIndex: 21, title: "Radiator flush & coolant", dueDays: -3, dueKmDelta: null, vendor: "Tazara Fleet Workshop", note: "Overdue — coolant leak check" },
    { truckIndex: 22, title: "Gearbox overhaul", dueDays: 2, dueKmDelta: null, vendor: "Tabata Diesel Works", note: "Truck in workshop" },
    { truckIndex: 23, title: "Body panel & paint", dueDays: 5, dueKmDelta: null, vendor: "Tazara Fleet Workshop", note: "Awaiting paint booth" },
  ];
  for (const item of openServices) {
    const truck = truckSeeds[item.truckIndex]!;
    const dueDate = item.dueDays === null ? null : dateAt(invDayAgoKey(item.dueDays), 12);
    const dueOdometerKm = item.dueKmDelta === null ? null : Math.max(0, truck.finalOdo + item.dueKmDelta);
    serviceRows.push({
      id: `srv-${pad(++serviceSeq, 4)}`,
      truckId: truck.id,
      title: item.title,
      dueDate,
      dueOdometerKm,
      doneAt: null,
      odometerKm: null,
      cost: null,
      vendor: item.vendor,
      notes: item.note,
      createdAt: ago(int(12, 35), 11),
    });
  }

  // ── Jobs: one year of container moves, today's live board and upcoming bookings ──
  type JobSeed = {
    id: string;
    jobNumber: string;
    customerId: string;
    pickupId: string;
    dropoffId: string;
    containerSize: Size;
    containerNumber: string;
    reference: string;
    status: JobStatus;
    scheduledAt: Date;
    startedAt: Date | null;
    deliveredAt: Date | null;
    truckId: string | null;
    driverId: string | null;
    price: number;
    extraCharges: number;
    driverTripPay: number;
    invoiceId: string | null;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  const jobSeeds: JobSeed[] = [];
  const containerOwners = ["MSCU", "MAEU", "CMAU", "HLXU", "ONEU", "EGHU", "TCLU", "TGHU", "SUDU", "FCIU", "TRHU", "BMOU"];
  let containerSeq = 0;
  const nextContainerNumber = () => {
    const n = ++containerSeq;
    const owner = containerOwners[(n * 7) % containerOwners.length]!;
    const digits = String(100_000 + ((n * 7_919) % 900_000)).padStart(6, "0");
    return `${owner} ${digits.slice(0, 3)} ${digits.slice(3)} ${n % 10}`;
  };
  let referenceSeq = 0;
  const nextReference = (dayKey: string) => `${pick(["BK", "DO", "SO", "CR"])}-${dayKey.slice(2, 4)}${dayKey.slice(5, 7)}-${pad(++referenceSeq, 4)}`;
  const priceFor = (customerId: string, route: RouteDef, size: Size) =>
    overridePrice.get(priceKey(route.fromId, route.toId, size, customerId)) ??
    generalPrice.get(priceKey(route.fromId, route.toId, size, null))!;
  const truckEligible = (truck: TruckSeed, offset: number) => {
    const stopped = truck.retireOffset ?? truck.outOfServiceOffset;
    return stopped === null || offset > stopped;
  };
  const driverEligible = (driver: EmployeeSeed, offset: number) => {
    if (driver.status === "TERMINATED" && driver.terminationOffset !== null) return offset > driver.terminationOffset;
    if (driver.status === "ON_LEAVE" && driver.leaveSinceOffset !== null) return offset > driver.leaveSinceOffset;
    return true;
  };
  const activeCustomers = customers.filter((c) => c.inactiveAtOffset === null);
  const cancelledNotes = [
    "Customer cancelled before loading.",
    "Container not released by port in time.",
    "Booking replaced by a later vessel.",
    "Customer deferred the move to next week.",
  ];
  const deliveredNotes = [
    "Customer gate delay at pickup.",
    "Seal checked at delivery.",
    "Delivery note signed by security.",
    "Driver waited for empty container inspection.",
  ];

  for (let offset = HISTORY_DAYS - 1; offset >= 1; offset--) {
    const dayKey = dayAgoKey(offset);
    const weekday = keyToUtc(dayKey).getUTCDay();
    const progress = (HISTORY_DAYS - offset) / HISTORY_DAYS;
    const growth = 0.80 + 0.32 * progress;
    const weekdayFactor = weekday === 0 ? 0.25 : weekday === 6 ? 0.74 : weekday === 5 ? 1.08 : weekday === 1 ? 0.96 : weekday === 4 ? 1.02 : 0.98;
    const dayOfYear = HISTORY_DAYS - offset;
    const monthPart = dayKey.slice(5, 7);
    const seasonal = 1 + 0.11 * Math.sin((dayOfYear / 365) * Math.PI * 2 + 0.8) + (monthPart === "12" ? 0.05 : monthPart === "01" ? -0.03 : 0);
    const count = Math.max(1, Math.floor(18.5 * growth * weekdayFactor * seasonal + rand()));
    const eligibleCustomers = customers.filter((c) => c.inactiveAtOffset === null || offset >= c.inactiveAtOffset);
    const eligibleTrucks = truckSeeds.filter((t) => truckEligible(t, offset));
    const eligibleDrivers = drivers.filter((d) => driverEligible(d, offset));
    for (let n = 0; n < count; n++) {
      const customer = weightedPick(eligibleCustomers, (c) => c.weight);
      const route = weightedPick(routes, (r) => r.weight);
      const size: Size = chance(0.62) ? "FT40" : "FT20";
      const price = priceFor(customer.id, route, size);
      const extraCharges = chance(0.14) ? roundAmount(5_000, 45_000, 5_000) : 0;
      const isDelivered = !chance(0.06);
      const scheduledAt = dateAt(dayKey, int(6, 14), pick([0, 15, 30, 45]));
      let startedAt: Date | null = null;
      let deliveredAt: Date | null = null;
      let truckId: string | null = null;
      let driverId: string | null = null;
      let driverTripPay = 0;
      let notes: string | null = null;
      if (isDelivered) {
        const truck = pick(eligibleTrucks);
        const driver = pick(eligibleDrivers);
        truckId = truck.id;
        driverId = driver.id;
        driverTripPay = driver.perTripPay;
        startedAt = new Date(scheduledAt.getTime() + int(20, 90) * 60_000);
        deliveredAt = new Date(startedAt.getTime() + int(100, 330) * 60_000);
        notes = chance(0.06) ? pick(deliveredNotes) : null;
      } else {
        notes = pick(cancelledNotes);
        if (chance(0.35)) {
          const truck = pick(eligibleTrucks);
          const driver = pick(eligibleDrivers);
          truckId = truck.id;
          driverId = driver.id;
          driverTripPay = driver.perTripPay;
        }
      }
      jobSeeds.push({
        id: "",
        jobNumber: "",
        customerId: customer.id,
        pickupId: route.fromId,
        dropoffId: route.toId,
        containerSize: size,
        containerNumber: nextContainerNumber(),
        reference: nextReference(dayKey),
        status: isDelivered ? "DELIVERED" : "CANCELLED",
        scheduledAt,
        startedAt,
        deliveredAt,
        truckId,
        driverId,
        price,
        extraCharges,
        driverTripPay,
        invoiceId: null,
        notes,
        createdAt: ago(offset + int(1, 3), int(8, 16), pick([0, 15, 30, 45])),
        updatedAt: deliveredAt ?? pastAt(dayKey, int(15, 18), int(0, 50)),
      });
    }
  }

  // Today's board: 6 in transit, 5 assigned, 4 delivered, 2 pending and 1 cancelled.
  type TodaySpec = { status: JobStatus; truckIndex: number | null; driverIndex: number | null; sched: number; start?: number; deliver?: number; note: string | null };
  const todaySpecs: TodaySpec[] = [
    ...Array.from({ length: 6 }, (_, i) => ({
      status: "IN_TRANSIT" as const, truckIndex: i, driverIndex: i, sched: 0.08 + i * 0.02, start: 0.38 + i * 0.05,
      note: i === 0 ? "Container loaded, heading to depot." : null,
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      status: "ASSIGNED" as const, truckIndex: 6 + i, driverIndex: 6 + i, sched: 0.22 + i * 0.04,
      note: i === 4 ? "Waiting for port gate pass." : null,
    })),
    ...Array.from({ length: 4 }, (_, i) => ({
      status: "DELIVERED" as const, truckIndex: 11 + i, driverIndex: 11 + i, sched: 0.05 + i * 0.02, start: 0.20 + i * 0.03,
      deliver: 0.62 + i * 0.06, note: i === 0 ? "Delivery note signed by customer." : null,
    })),
    { status: "PENDING", truckIndex: null, driverIndex: null, sched: 0.58, note: "Awaiting truck allocation." },
    { status: "PENDING", truckIndex: null, driverIndex: null, sched: 0.76, note: null },
    { status: "CANCELLED", truckIndex: null, driverIndex: null, sched: 0.44, note: "Customer cancelled before loading." },
  ];
  const todayKey = TODAY;
  for (const spec of todaySpecs) {
    const customer = weightedPick(activeCustomers, (c) => c.weight);
    const route = weightedPick(routes, (r) => r.weight);
    const size: Size = chance(0.62) ? "FT40" : "FT20";
    const truck = spec.truckIndex === null ? null : truckSeeds[spec.truckIndex]!;
    const driver = spec.driverIndex === null ? null : activeDrivers[spec.driverIndex]!;
    const scheduledAt = todayFraction(spec.sched);
    const startedAt = spec.start === undefined ? null : todayFraction(spec.start);
    const deliveredAt = spec.deliver === undefined ? null : todayFraction(spec.deliver);
    const createdAt = new Date(Math.max(todayStart.getTime(), scheduledAt.getTime() - int(1, 36) * 3_600_000));
    jobSeeds.push({
      id: "",
      jobNumber: "",
      customerId: customer.id,
      pickupId: route.fromId,
      dropoffId: route.toId,
      containerSize: size,
      containerNumber: nextContainerNumber(),
      reference: nextReference(todayKey),
      status: spec.status,
      scheduledAt,
      startedAt,
      deliveredAt,
      truckId: truck?.id ?? null,
      driverId: driver?.id ?? null,
      price: priceFor(customer.id, route, size),
      extraCharges: chance(0.16) ? roundAmount(5_000, 35_000, 5_000) : 0,
      driverTripPay: driver?.perTripPay ?? 0,
      invoiceId: null,
      notes: spec.note,
      createdAt,
      updatedAt: deliveredAt ?? startedAt ?? scheduledAt,
    });
  }

  // Upcoming bookings over the next five days (all PENDING and unassigned).
  for (let n = 0; n < 8; n++) {
    const dayAhead = [1, 1, 2, 2, 3, 4, 5, 5][n]!;
    const dayKey = shiftKey(TODAY, dayAhead);
    const customer = weightedPick(activeCustomers, (c) => c.weight);
    const route = weightedPick(routes, (r) => r.weight);
    const size: Size = chance(0.58) ? "FT40" : "FT20";
    const scheduledAt = dateAt(dayKey, int(7, 15), pick([0, 30]));
    const createdAt = pastAt(TODAY, int(8, 18), int(0, 50));
    jobSeeds.push({
      id: "",
      jobNumber: "",
      customerId: customer.id,
      pickupId: route.fromId,
      dropoffId: route.toId,
      containerSize: size,
      containerNumber: nextContainerNumber(),
      reference: nextReference(dayKey),
      status: "PENDING",
      scheduledAt,
      startedAt: null,
      deliveredAt: null,
      truckId: null,
      driverId: null,
      price: priceFor(customer.id, route, size),
      extraCharges: 0,
      driverTripPay: 0,
      invoiceId: null,
      notes: chance(0.35) ? "Booked via customer portal." : null,
      createdAt,
      updatedAt: createdAt,
    });
  }

  // Number jobs chronologically so job numbers run in order within each year.
  jobSeeds.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime() || a.reference.localeCompare(b.reference));
  const jobYearSeq = new Map<string, number>();
  for (let i = 0; i < jobSeeds.length; i++) {
    const job = jobSeeds[i]!;
    job.id = `job-${pad(i + 1, 5)}`;
    const year = darDate(job.scheduledAt).slice(0, 4);
    const seq = (jobYearSeq.get(year) ?? 0) + 1;
    jobYearSeq.set(year, seq);
    job.jobNumber = `J-${year}-${pad(seq, 4)}`;
  }
  const workedDriverDays = new Set<string>();
  for (const job of jobSeeds) {
    if (job.status === "DELIVERED" && job.driverId && job.deliveredAt) workedDriverDays.add(`${job.driverId}|${darDate(job.deliveredAt)}`);
  }

  // ── Invoices, payments and credit notes, built from delivered jobs by billing cycle ──
  type PaymentSeed = {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    paidKey: string;
    notes: string | null;
    reversedKey: string | null;
    reversalReason: string | null;
  };
  type CreditSeed = {
    invoiceId: string;
    amount: number;
    reason: string;
    issuedKey: string;
    voidedKey: string | null;
    voidReason: string | null;
  };
  type InvoiceSeed = {
    id: string;
    number: string;
    customerId: string;
    profile: PaymentProfile;
    status: InvoiceStatus;
    issueKey: string;
    dueKey: string;
    issueDate: Date;
    dueDate: Date;
    total: number;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
    jobs: JobSeed[];
    payments: PaymentSeed[];
    credits: CreditSeed[];
  };
  const capKey = (key: string) => (key > TODAY ? TODAY : key);
  const dayStartAt = (key: string) => dateAt(key, 0, 0);
  const nextMonthKey = (month: string) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  };
  const weekStartKey = (deliveredKey: string) => {
    const dow = keyToUtc(deliveredKey).getUTCDay();
    return shiftKey(deliveredKey, -((dow + 6) % 7));
  };

  // Recent deliveries (last 8 days) wait for the next billing run; a few old ones are held back too.
  const invoiceCandidates = jobSeeds.filter((job) => {
    if (job.status !== "DELIVERED" || !job.deliveredAt) return false;
    const deliveredKey = darDate(job.deliveredAt);
    if (dayDiff(TODAY, deliveredKey) < UNINVOICED_RECENT_DAYS) return false;
    if (chance(0.03)) {
      job.notes = "Delivered — awaiting customer confirmation before invoicing.";
      return false;
    }
    return true;
  });

  const rawGroups = new Map<string, { key: string; customer: CustomerSeed; issueKey: string; jobs: JobSeed[] }>();
  for (const job of invoiceCandidates) {
    const customer = customerById.get(job.customerId)!;
    const deliveredKey = darDate(job.deliveredAt!);
    const cycle = customer.row.billingCycle ?? "MONTHLY";
    let groupKey: string;
    let issueKey: string;
    if (cycle === "PER_JOB") {
      groupKey = `P|${job.id}`;
      issueKey = shiftKey(deliveredKey, 1);
    } else if (cycle === "WEEKLY") {
      const weekStart = weekStartKey(deliveredKey);
      groupKey = `W|${customer.id}|${weekStart}`;
      issueKey = shiftKey(weekStart, 7);
    } else {
      const month = deliveredKey.slice(0, 7);
      groupKey = `M|${customer.id}|${month}`;
      issueKey = `${nextMonthKey(month)}-01`;
    }
    if (issueKey > TODAY) continue; // current month's monthly billing happens next month
    const existing = rawGroups.get(groupKey);
    if (existing) existing.jobs.push(job);
    else rawGroups.set(groupKey, { key: groupKey, customer, issueKey, jobs: [job] });
  }

  const rawInvoices = [...rawGroups.values()].sort(
    (a, b) => a.issueKey.localeCompare(b.issueKey) || a.customer.id.localeCompare(b.customer.id) || a.key.localeCompare(b.key),
  );
  const invoiceYearSeq = new Map<string, number>();
  const invoiceSeeds: InvoiceSeed[] = rawInvoices.map((group, index) => {
    const total = group.jobs.reduce((sum, job) => sum + job.price + job.extraCharges, 0);
    const year = group.issueKey.slice(0, 4);
    const seq = (invoiceYearSeq.get(year) ?? 0) + 1;
    invoiceYearSeq.set(year, seq);
    const terms = group.customer.row.paymentTermsDays ?? 30;
    const dueKey = shiftKey(group.issueKey, terms);
    const createdAt = pastAt(group.issueKey, int(8, 12), int(0, 50));
    return {
      id: `inv-${pad(index + 1, 5)}`,
      number: `INV-${year}-${pad(seq, 4)}`,
      customerId: group.customer.id,
      profile: group.customer.profile,
      status: "SENT",
      issueKey: group.issueKey,
      dueKey,
      issueDate: dayStartAt(group.issueKey),
      dueDate: dayStartAt(dueKey),
      total,
      notes: null,
      createdAt,
      updatedAt: createdAt,
      jobs: group.jobs,
      payments: [],
      credits: [],
    };
  });
  for (const inv of invoiceSeeds) for (const job of inv.jobs) job.invoiceId = inv.id;

  // Drafts, voided invoices (jobs released) and fully credited invoices.
  type SpecialKind = "DRAFT" | "VOID" | "CREDITED";
  const specials = new Map<string, SpecialKind>();
  const markSpecial = (inv: InvoiceSeed, kind: SpecialKind) => {
    if (specials.has(inv.id)) return false;
    specials.set(inv.id, kind);
    return true;
  };
  let draftCount = 0;
  for (let i = invoiceSeeds.length - 1; i >= 0 && draftCount < 10; i -= 19) {
    const inv = invoiceSeeds[i]!;
    if (dayDiff(TODAY, inv.issueKey) <= 35 && markSpecial(inv, "DRAFT")) draftCount++;
  }
  let voidCount = 0;
  for (let i = 11; i < invoiceSeeds.length && voidCount < 14; i += 173) {
    if (markSpecial(invoiceSeeds[i]!, "VOID")) voidCount++;
  }
  let creditedCount = 0;
  for (let i = 53; i < invoiceSeeds.length && creditedCount < 22; i += 109) {
    if (markSpecial(invoiceSeeds[i]!, "CREDITED")) creditedCount++;
  }

  // Guarantee open invoices in every overdue aging bucket.
  type ForcedKind = "FORCED_PARTIAL" | "FORCED_SENT";
  const forced = new Map<string, ForcedKind>();
  const bucketSpecs: { min: number; max: number; kind: ForcedKind }[] = [
    { min: 1, max: 30, kind: "FORCED_PARTIAL" },
    { min: 31, max: 60, kind: "FORCED_SENT" },
    { min: 61, max: 90, kind: "FORCED_PARTIAL" },
    { min: 91, max: 100_000, kind: "FORCED_SENT" },
  ];
  for (const bucket of bucketSpecs) {
    let found = 0;
    for (const inv of invoiceSeeds) {
      if (specials.has(inv.id) || forced.has(inv.id)) continue;
      const dueOffset = dayDiff(TODAY, inv.dueKey);
      if (dueOffset >= bucket.min && dueOffset <= bucket.max) {
        forced.set(inv.id, bucket.kind);
        if (++found >= 3) break;
      }
    }
    if (found === 0) throw new Error(`No invoices found for overdue bucket ${bucket.min}-${bucket.max}.`);
  }

  const payMethods: PaymentMethod[] = ["BANK_TRANSFER", "CASH", "BANK_TRANSFER", "MOBILE_MONEY", "BANK_TRANSFER", "CHEQUE", "CASH", "BANK_TRANSFER", "MOBILE_MONEY", "BANK_TRANSFER"];
  let paymentSeq = 0;
  const addPayment = (
    inv: InvoiceSeed,
    amount: number,
    paidKey: string,
    extra: { notes?: string | null; reversedKey?: string | null; reversalReason?: string | null } = {},
  ) => {
    const seq = ++paymentSeq;
    inv.payments.push({
      invoiceId: inv.id,
      amount,
      method: payMethods[(seq - 1) % payMethods.length]!,
      reference: `PAY-${pad(seq, 5)}`,
      paidKey: capKey(paidKey),
      notes: extra.notes ?? null,
      reversedKey: extra.reversedKey ? capKey(extra.reversedKey) : null,
      reversalReason: extra.reversalReason ?? null,
    });
  };
  const addCredit = (
    inv: InvoiceSeed,
    amount: number,
    issuedKey: string,
    reason: string,
    extra: { voidedKey?: string | null; voidReason?: string | null } = {},
  ) => {
    inv.credits.push({
      invoiceId: inv.id,
      amount,
      reason,
      issuedKey: capKey(issuedKey),
      voidedKey: extra.voidedKey ? capKey(extra.voidedKey) : null,
      voidReason: extra.voidReason ?? null,
    });
  };
  const reversalReasons = ["Wrong invoice receipted.", "Cheque bounced.", "Duplicate mobile money entry.", "Amount posted twice."];
  const creditReasons = ["Short-delivery adjustment", "Waiting-time overcharge removed", "Agreed rate correction", "Duplicate port charge", "Damaged seal inspection fee"];
  const voidCreditReasons = ["Credit note raised on wrong invoice.", "Credit cancelled by management.", "Credit note duplicated."];

  for (let i = 0; i < invoiceSeeds.length; i++) {
    const inv = invoiceSeeds[i]!;
    const special = specials.get(inv.id);
    const ageDays = dayDiff(TODAY, inv.issueKey);
    const dueOffset = dayDiff(TODAY, inv.dueKey);

    if (special === "DRAFT") {
      inv.status = "DRAFT";
      inv.notes = pick(["Draft — awaiting customer confirmation.", "Draft — checking delivery notes before sending."]);
      continue;
    }
    if (special === "VOID") {
      inv.status = "VOID";
      for (const job of inv.jobs) job.invoiceId = null;
      inv.notes = pick(["Voided — duplicate invoice.", "Voided — raised on wrong customer.", "Voided — jobs moved to a corrected invoice."]);
      continue;
    }
    if (special === "CREDITED") {
      inv.status = "CREDITED";
      const issuedKey = capKey(shiftKey(inv.issueKey, int(1, 10)));
      addCredit(inv, inv.total, issuedKey, pick(["Service failure — full credit", "Customer dispute — full credit", "Rate correction — full credit"]));
      inv.notes = "Full credit note issued.";
      continue;
    }

    // Reversed payments and voided credit notes are history only; they do not affect the balance.
    if (i % 71 === 20 && ageDays >= 2) {
      const paidKey = capKey(shiftKey(inv.issueKey, int(1, Math.min(15, ageDays))));
      const gap = Math.max(1, dayDiff(TODAY, paidKey));
      const reversedKey = capKey(shiftKey(paidKey, int(1, Math.min(6, gap))));
      const amount = Math.max(1000, Math.min(inv.total - 1000, roundTo(inv.total * (0.25 + rand() * 0.35), 1000)));
      addPayment(inv, amount, paidKey, { reversedKey, reversalReason: pick(reversalReasons) });
    }
    if (i % 97 === 13 && ageDays >= 4) {
      const issuedKey = capKey(shiftKey(inv.issueKey, int(1, Math.min(2, ageDays))));
      const gap = Math.max(1, dayDiff(TODAY, issuedKey));
      const voidedKey = capKey(shiftKey(issuedKey, int(1, Math.min(4, gap))));
      const amount = Math.max(1000, Math.min(inv.total - 1000, roundTo(inv.total * (0.08 + rand() * 0.18), 1000)));
      addCredit(inv, amount, issuedKey, pick(creditReasons.slice(0, 4)), { voidedKey, voidReason: pick(voidCreditReasons) });
    }

    const forcedKind = forced.get(inv.id);
    if (forcedKind === "FORCED_SENT") {
      inv.status = "SENT";
      inv.notes = "Payment not yet received.";
      continue;
    }
    if (forcedKind === "FORCED_PARTIAL") {
      const paidKey = ageDays > 2 ? capKey(shiftKey(inv.issueKey, int(1, Math.min(20, ageDays)))) : TODAY;
      const amount = Math.max(1000, Math.min(inv.total - 1000, roundTo(inv.total * (0.30 + rand() * 0.20), 1000)));
      addPayment(inv, amount, paidKey);
      inv.status = "PARTIAL";
      inv.notes = "Part payment received; balance still due.";
      continue;
    }

    // A few ordinary invoices carry a partial active credit note.
    let activeCredit = 0;
    if (ageDays >= 5 && i % 53 === 17) {
      const amount = Math.max(1000, Math.min(inv.total - 1000, roundTo(inv.total * (0.08 + rand() * 0.22), 1000)));
      const issuedKey = capKey(shiftKey(inv.issueKey, int(1, Math.min(12, ageDays))));
      addCredit(inv, amount, issuedKey, pick(creditReasons));
      activeCredit = amount;
    }
    const cashTotal = inv.total - activeCredit;
    const partAmount = (minPct: number, maxPct: number) =>
      Math.max(1000, Math.min(cashTotal - 1000, roundTo(cashTotal * (minPct + rand() * (maxPct - minPct)), 1000)));

    if (inv.profile === "good") {
      const roll = rand();
      if (roll < 0.95) {
        const targetKey = shiftKey(inv.dueKey, -int(0, 5));
        const payKey = targetKey < inv.issueKey ? inv.issueKey : targetKey;
        if (payKey <= TODAY) addPayment(inv, cashTotal, payKey);
      } else if (roll < 0.99) {
        const targetKey = shiftKey(inv.dueKey, -int(0, 3));
        const payKey = targetKey < inv.issueKey ? inv.issueKey : targetKey;
        if (payKey <= TODAY) addPayment(inv, partAmount(0.55, 0.78), payKey);
      }
    } else if (inv.profile === "average") {
      const roll = rand();
      if (roll < 0.78) {
        const payKey = shiftKey(inv.dueKey, int(-1, 5));
        if (payKey <= TODAY) addPayment(inv, cashTotal, payKey < inv.issueKey ? inv.issueKey : payKey);
      } else if (roll < 0.94) {
        const payKey = shiftKey(inv.dueKey, int(-2, 3));
        if (payKey <= TODAY) addPayment(inv, partAmount(0.40, 0.70), payKey < inv.issueKey ? inv.issueKey : payKey);
      }
    } else if (inv.profile === "slow") {
      const roll = rand();
      if (roll < 0.42) {
        const firstKey = shiftKey(inv.dueKey, int(4, 22));
        const secondKey = shiftKey(firstKey, int(7, 28));
        if (secondKey <= TODAY) {
          const firstAmount = partAmount(0.45, 0.65);
          addPayment(inv, firstAmount, firstKey);
          addPayment(inv, cashTotal - firstAmount, secondKey);
        } else if (firstKey <= TODAY) {
          addPayment(inv, partAmount(0.35, 0.60), firstKey);
        }
      } else if (roll < 0.72) {
        const payKey = shiftKey(inv.dueKey, int(4, 22));
        if (payKey <= TODAY) addPayment(inv, partAmount(0.35, 0.65), payKey);
      }
    } else {
      const roll = rand();
      if (roll < 0.10) {
        const payKey = shiftKey(inv.dueKey, int(25, 95));
        if (payKey <= TODAY) addPayment(inv, cashTotal, payKey);
      } else if (roll < 0.45) {
        const payKey = shiftKey(inv.dueKey, int(15, 70));
        if (payKey <= TODAY) addPayment(inv, partAmount(0.20, 0.45), payKey);
      }
    }

    let paidActive = 0;
    for (const payment of inv.payments) if (payment.reversedKey === null) paidActive += payment.amount;
    let creditedActive = 0;
    for (const credit of inv.credits) if (credit.voidedKey === null) creditedActive += credit.amount;
    const balance = inv.total - paidActive - creditedActive;
    if (balance < 0) throw new Error(`Invoice ${inv.number} over-settled by ${-balance}.`);
    inv.status = balance <= 0 ? (paidActive > 0 ? "PAID" : "CREDITED") : paidActive + creditedActive > 0 ? "PARTIAL" : "SENT";
    if (inv.notes === null && inv.status === "PARTIAL") inv.notes = "Part payment received; balance carried forward.";
    if (inv.notes === null && inv.status === "SENT" && dueOffset > 0) inv.notes = "Payment reminder sent.";
  }

  const latestInvoiceActivity = (inv: InvoiceSeed) => {
    let latest = inv.issueKey;
    for (const payment of inv.payments) {
      if (payment.paidKey > latest) latest = payment.paidKey;
      if (payment.reversedKey && payment.reversedKey > latest) latest = payment.reversedKey;
    }
    for (const credit of inv.credits) {
      if (credit.issuedKey > latest) latest = credit.issuedKey;
      if (credit.voidedKey && credit.voidedKey > latest) latest = credit.voidedKey;
    }
    if (inv.status === "VOID" && latest === inv.issueKey) latest = capKey(shiftKey(inv.issueKey, 1));
    return latest;
  };
  for (const inv of invoiceSeeds) inv.updatedAt = pastAt(latestInvoiceActivity(inv), 15);

  const invoiceRows: Prisma.InvoiceCreateManyInput[] = invoiceSeeds.map((inv) => ({
    id: inv.id,
    number: inv.number,
    customerId: inv.customerId,
    status: inv.status,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    total: inv.total,
    notes: inv.notes,
    createdAt: inv.createdAt,
    updatedAt: inv.updatedAt,
  }));

  const rawPaymentSeeds = invoiceSeeds.flatMap((inv) => inv.payments);
  rawPaymentSeeds.sort((a, b) => a.paidKey.localeCompare(b.paidKey) || a.invoiceId.localeCompare(b.invoiceId) || a.reference.localeCompare(b.reference));
  const paymentRows: Prisma.PaymentCreateManyInput[] = rawPaymentSeeds.map((payment, index) => ({
    id: `pmt-${pad(index + 1, 5)}`,
    invoiceId: payment.invoiceId,
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    paidAt: dayStartAt(payment.paidKey),
    notes: payment.notes,
    reversedAt: payment.reversedKey ? pastAt(payment.reversedKey, int(14, 17)) : null,
    reversalReason: payment.reversalReason,
    createdAt: pastAt(payment.paidKey, int(9, 16)),
  }));

  const rawCreditSeeds = invoiceSeeds.flatMap((inv) => inv.credits);
  rawCreditSeeds.sort((a, b) => a.issuedKey.localeCompare(b.issuedKey) || a.invoiceId.localeCompare(b.invoiceId) || a.reason.localeCompare(b.reason));
  const creditYearSeq = new Map<string, number>();
  const creditRows: Prisma.CreditNoteCreateManyInput[] = rawCreditSeeds.map((credit, index) => {
    const year = credit.issuedKey.slice(0, 4);
    const seq = (creditYearSeq.get(year) ?? 0) + 1;
    creditYearSeq.set(year, seq);
    return {
      id: `cn-${pad(index + 1, 5)}`,
      number: `CN-${year}-${pad(seq, 4)}`,
      invoiceId: credit.invoiceId,
      amount: credit.amount,
      reason: credit.reason,
      issuedAt: dayStartAt(credit.issuedKey),
      voidedAt: credit.voidedKey ? pastAt(credit.voidedKey, int(15, 17)) : null,
      voidReason: credit.voidReason,
      createdAt: pastAt(credit.issuedKey, int(9, 16)),
    };
  });

  // ── Payment reminders: overdue follow-up history, promises and stale contacts ──
  const reminderInvoicesByCustomer = new Map<string, InvoiceSeed[]>();
  for (const inv of invoiceSeeds) {
    if (inv.status === "DRAFT" || inv.status === "VOID") continue;
    const list = reminderInvoicesByCustomer.get(inv.customerId);
    if (list) list.push(inv);
    else reminderInvoicesByCustomer.set(inv.customerId, [inv]);
  }
  const overdueAt = (invs: InvoiceSeed[], dayKey: string) => {
    let total = 0;
    for (const inv of invs) {
      if (inv.issueKey > dayKey || inv.dueKey >= dayKey) continue;
      const paid = inv.payments.reduce((sum, p) => sum + (p.reversedKey === null && p.paidKey <= dayKey ? p.amount : 0), 0);
      const credited = inv.credits.reduce((sum, c) => sum + (c.voidedKey === null && c.issuedKey <= dayKey ? c.amount : 0), 0);
      total += Math.max(0, inv.total - paid - credited);
    }
    return total;
  };
  // Follow-up history is only kept for accounts that still have something overdue today.
  const overdueCustomerIds: string[] = [];
  for (const customer of customers) {
    const invs = reminderInvoicesByCustomer.get(customer.id) ?? [];
    let balance = 0;
    for (const inv of invs) {
      if (inv.status !== "SENT" && inv.status !== "PARTIAL") continue;
      if (inv.dueKey >= TODAY) continue;
      const paid = inv.payments.reduce((sum, p) => sum + (p.reversedKey === null ? p.amount : 0), 0);
      const credited = inv.credits.reduce((sum, c) => sum + (c.voidedKey === null ? c.amount : 0), 0);
      balance += Math.max(0, inv.total - paid - credited);
    }
    if (balance > 0) overdueCustomerIds.push(customer.id);
  }
  const reminderUsers = await db.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const reminderChannels = ["WHATSAPP", "WHATSAPP", "CALL", "VISIT", "WHATSAPP", "CALL", "OTHER"] as const;
  const reminderNotes = [
    "Called office, invoice emailed again.",
    "Customer says payment is with finance.",
    "WhatsApp reminder read, no reply yet.",
    "Visited depot, met accounts clerk.",
    "Cheque promised but not delivered.",
    "Finance manager asked for a statement.",
    "Customer disputed one invoice line, resolved.",
    "Agreed to clear half this week.",
    "No answer on office line, sent WhatsApp.",
    "Owner travelling, follow up with accountant.",
  ];
  type ReminderSeed = {
    customerId: string;
    userId: string | null;
    channel: (typeof reminderChannels)[number];
    note: string | null;
    promisedKey: string | null;
    amountOverdue: number;
    createdKey: string;
    hour: number;
    minute: number;
  };
  const rawReminders: ReminderSeed[] = [];
  for (let ci = 0; ci < overdueCustomerIds.length; ci++) {
    const customerId = overdueCustomerIds[ci]!;
    if (ci % 9 === 4) continue; // some overdue accounts have not been contacted yet
    const invs = reminderInvoicesByCustomer.get(customerId) ?? [];
    if (overdueAt(invs, TODAY) <= 0) continue;
    const plan = ci % 10;
    const latestOffset =
      plan <= 1 ? int(0, 1) // fresh contact, may hold a promise still to come
        : plan <= 5 ? int(2, 6)
          : plan <= 8 ? int(8, 16)
            : int(17, 34);
    const count = 1 + ((ci * 7 + int(0, 2)) % 3);
    for (let r = count - 1; r >= 0; r--) {
      const offset = latestOffset + r * int(5, 12);
      const createdKey = dayAgoKey(offset);
      const amountOverdue = overdueAt(invs, createdKey);
      if (amountOverdue <= 0) continue;
      let promisedKey: string | null = null;
      if (r === 0) {
        if (plan <= 1) promisedKey = shiftKey(TODAY, int(1, 10));
        else if (plan === 2 || plan === 6 || plan === 9) promisedKey = shiftKey(TODAY, -int(1, Math.max(1, latestOffset - 1)));
      } else if (chance(0.30)) {
        promisedKey = shiftKey(createdKey, int(4, 16));
        if (promisedKey > TODAY) promisedKey = shiftKey(TODAY, -1);
      }
      rawReminders.push({
        customerId,
        userId: reminderUsers.length && (ci + r) % 11 !== 0 ? reminderUsers[(ci + r) % reminderUsers.length]!.id : null,
        channel: reminderChannels[(ci + r * 3) % reminderChannels.length]!,
        note: reminderNotes[(ci * 3 + r * 5) % reminderNotes.length]!,
        promisedKey,
        amountOverdue,
        createdKey,
        hour: int(8, 17),
        minute: pick([0, 10, 15, 20, 30, 35, 40, 45, 50]),
      });
    }
  }
  rawReminders.sort((a, b) => a.createdKey.localeCompare(b.createdKey) || a.customerId.localeCompare(b.customerId) || a.channel.localeCompare(b.channel));
  const reminderRows: Prisma.PaymentReminderCreateManyInput[] = rawReminders.map((rem, index) => ({
    id: `rem-${pad(index + 1, 5)}`,
    customerId: rem.customerId,
    userId: rem.userId,
    channel: rem.channel,
    note: rem.note,
    promisedDate: rem.promisedKey ? dateAt(rem.promisedKey, 0, 0) : null,
    amountOverdue: rem.amountOverdue,
    createdAt: pastAt(rem.createdKey, rem.hour, rem.minute),
  }));

  // ── Payroll: twelve months of salary + trip pay, with the current month partly paid ──
  const monthDayKey = (month: string, day: number) => {
    let d = Math.max(1, Math.min(day, monthEndDay(month)));
    if (month === CURRENT_MONTH) d = Math.min(d, Number(TODAY.slice(8, 10)));
    const key = `${month}-${pad(d)}`;
    return key > TODAY ? TODAY : key;
  };
  const monthDayPast = (month: string, day: number, hour = 10, minute = 0) => pastAt(monthDayKey(month, day), hour, minute);

  const tripStatsByMonthDriver = new Map<string, { trips: number; pay: number }>();
  for (const job of jobSeeds) {
    if (job.status !== "DELIVERED" || !job.driverId || !job.deliveredAt) continue;
    const month = darMonthOf(job.deliveredAt);
    const key = `${month}|${job.driverId}`;
    const stats = tripStatsByMonthDriver.get(key) ?? { trips: 0, pay: 0 };
    stats.trips += 1;
    stats.pay += job.driverTripPay;
    tripStatsByMonthDriver.set(key, stats);
  }
  const payrollMonths: string[] = [];
  for (let back = 11; back >= 0; back--) payrollMonths.push(monthKeyMonthsBack(back));
  const terminationMonthByEmployee = new Map<string, string | null>();
  for (const employee of employeeSeeds) {
    terminationMonthByEmployee.set(employee.id, employee.terminationOffset === null ? null : darMonthOf(ago(employee.terminationOffset, 12)));
  }
  const payrollRows: Prisma.PayrollEntryCreateManyInput[] = [];
  let payrollSeq = 0;
  for (const month of payrollMonths) {
    for (const employee of employeeSeeds) {
      const tripStats = tripStatsByMonthDriver.get(`${month}|${employee.id}`);
      const tripPay = tripStats?.pay ?? 0;
      const terminationMonth = terminationMonthByEmployee.get(employee.id) ?? null;
      const afterTermination = terminationMonth !== null && month > terminationMonth;
      const baseSalary = afterTermination ? 0 : employee.baseSalary;
      if (baseSalary === 0 && tripPay === 0) continue;

      let allowances = 0;
      let deductions = 0;
      let advances = 0;
      if (baseSalary > 0) {
        if (employee.role === "DRIVER") allowances = roundTo(int(20, 60) * 1000, 5000);
        else if (employee.role === "TURNBOY") allowances = roundTo(int(10, 35) * 1000, 5000);
        else if (employee.role === "MECHANIC") allowances = roundTo(int(10, 30) * 1000, 5000);
        else allowances = roundTo(int(0, 25) * 1000, 5000);
        deductions = roundTo(baseSalary * 0.03 + int(0, 20) * 1000, 1000);
        advances = chance(0.12) ? int(2, 8) * 10_000 : 0;
      }
      const netPay = baseSalary + tripPay + allowances - deductions - advances;
      if (netPay < 0) throw new Error(`Negative net pay for ${employee.fullName} in ${month}.`);

      let paidAt: Date | null = null;
      if (month < CURRENT_MONTH) {
        paidAt = dayStartAt(monthDayKey(month, Math.min(28, monthEndDay(month))));
      } else if (employee.index < 6 || employee.index % 4 === 1) {
        const dayOfMonth = Number(TODAY.slice(8, 10));
        const paidKey = dayAgoKey(int(0, Math.min(4, Math.max(0, dayOfMonth - 1))));
        paidAt = dayStartAt(paidKey);
      }
      const id = `prl-${pad(++payrollSeq, 4)}`;
      const createdAt = pastAt(`${month}-01`, 8);
      payrollRows.push({
        id,
        employeeId: employee.id,
        month,
        baseSalary,
        tripPay,
        allowances,
        deductions,
        advances,
        netPay,
        paidAt,
        notes: month === CURRENT_MONTH && paidAt === null ? "Pending payment." : null,
        createdAt,
      });
      if (paidAt && netPay > 0) {
        addExpense({
          category: "SALARIES",
          amount: netPay,
          date: paidAt,
          description: `Salary ${month}: ${employee.fullName}`,
          paymentMethod: pick(["BANK_TRANSFER", "BANK_TRANSFER", "BANK_TRANSFER", "MOBILE_MONEY", "CASH"]),
          receiptRef: `SAL-${pad(payrollSeq, 4)}`,
          employeeId: employee.id,
          payrollEntryId: id,
        });
      }
    }
  }

  // ── Other operating expenses: tyres, tolls, trip allowances, office bills and sundries ──
  const nonRetiredTrucks = truckSeeds.filter((t) => t.retireOffset === null && t.outOfServiceOffset === null);
  const tyrePositions = ["front axle", "drive axle", "trailer axle", "spare"];
  let tyreSeq = 0;
  for (let back = 11; back >= 0; back--) {
    const month = monthKeyMonthsBack(back);
    const count = int(2, 3);
    for (let n = 0; n < count; n++) {
      const truck = pick(nonRetiredTrucks);
      const qty = int(1, 2);
      addExpense({
        category: "TYRES",
        amount: roundTo(qty * int(280_000, 480_000), 10_000),
        date: monthDayPast(month, int(2, 26), int(9, 16), pick([0, 15, 30, 45])),
        description: `Tyre${qty > 1 ? "s" : ""} — ${truck.plateNumber} (${pick(tyrePositions)})`,
        paymentMethod: pick(["BANK_TRANSFER", "CASH", "MOBILE_MONEY", "BANK_TRANSFER"]),
        receiptRef: `TYR-${pad(++tyreSeq, 4)}`,
        truckId: truck.id,
      });
    }
  }

  const deliveredJobsWithCrew = jobSeeds.filter(
    (job): job is JobSeed & { driverId: string; truckId: string; deliveredAt: Date } =>
      job.status === "DELIVERED" && job.driverId !== null && job.truckId !== null && job.deliveredAt !== null,
  );
  let tollSeq = 0;
  let allowanceSeq = 0;
  for (const job of deliveredJobsWithCrew) {
    if (chance(0.16)) {
      addExpense({
        category: "TOLLS_PARKING",
        amount: roundAmount(5_000, 24_000, 1_000),
        date: job.deliveredAt,
        description: `Toll & parking — ${job.jobNumber}`,
        paymentMethod: pick(["CASH", "CASH", "MOBILE_MONEY", "BANK_TRANSFER"]),
        receiptRef: `TOLL-${pad(++tollSeq, 5)}`,
        truckId: job.truckId,
        jobId: job.id,
        employeeId: job.driverId,
      });
    }
    if (chance(0.07)) {
      addExpense({
        category: "DRIVER_ALLOWANCE",
        amount: roundAmount(15_000, 60_000, 5_000),
        date: job.deliveredAt,
        description: `Trip allowance — ${employeesById.get(job.driverId)!.fullName} (${job.jobNumber})`,
        paymentMethod: pick(["CASH", "MOBILE_MONEY", "CASH"]),
        receiptRef: `ALW-${pad(++allowanceSeq, 5)}`,
        truckId: job.truckId,
        jobId: job.id,
        employeeId: job.driverId,
      });
    }
  }

  const officeBills: { label: string; min: number; max: number; day: number; methods: PaymentMethod[] }[] = [
    { label: "Office & yard rent", min: 2_400_000, max: 2_400_000, day: 2, methods: ["BANK_TRANSFER"] },
    { label: "TANESCO electricity", min: 220_000, max: 480_000, day: 6, methods: ["MOBILE_MONEY", "BANK_TRANSFER"] },
    { label: "DAWASA water", min: 60_000, max: 140_000, day: 7, methods: ["MOBILE_MONEY"] },
    { label: "Internet & airtime", min: 120_000, max: 180_000, day: 4, methods: ["BANK_TRANSFER", "MOBILE_MONEY"] },
    { label: "Security services", min: 350_000, max: 450_000, day: 5, methods: ["BANK_TRANSFER", "CASH"] },
    { label: "Cleaning & sanitation", min: 80_000, max: 150_000, day: 10, methods: ["CASH", "MOBILE_MONEY"] },
    { label: "Stationery & printing", min: 45_000, max: 110_000, day: 14, methods: ["CASH", "BANK_TRANSFER"] },
    { label: "Staff tea & drinking water", min: 60_000, max: 100_000, day: 17, methods: ["CASH"] },
  ];
  let officeSeq = 0;
  for (let back = 11; back >= 0; back--) {
    const month = monthKeyMonthsBack(back);
    for (const bill of officeBills) {
      addExpense({
        category: "OFFICE",
        amount: roundAmount(bill.min, bill.max, 10_000),
        date: monthDayPast(month, bill.day, int(9, 16), pick([0, 15, 30, 45])),
        description: `${bill.label} — ${monthLabel(month)}`,
        paymentMethod: pick(bill.methods),
        receiptRef: `OFF-${month.replace("-", "")}-${pad(++officeSeq, 3)}`,
      });
    }
  }

  const miscBills: { label: string; min: number; max: number }[] = [
    { label: "Port documentation & gate passes", min: 30_000, max: 120_000 },
    { label: "Weighbridge tickets", min: 20_000, max: 80_000 },
    { label: "Bank charges & transfer fees", min: 15_000, max: 60_000 },
    { label: "Safety supplies & first aid", min: 40_000, max: 150_000 },
    { label: "Vehicle cleaning & washing bay", min: 25_000, max: 70_000 },
    { label: "TASAC / TRA compliance fees", min: 50_000, max: 220_000 },
  ];
  let miscSeq = 0;
  for (let back = 11; back >= 0; back--) {
    const month = monthKeyMonthsBack(back);
    const count = int(1, 3);
    for (let n = 0; n < count; n++) {
      const bill = pick(miscBills);
      addExpense({
        category: "OTHER",
        amount: roundAmount(bill.min, bill.max, 5_000),
        date: monthDayPast(month, int(2, 26), int(9, 16), pick([0, 15, 30, 45])),
        description: `${bill.label} — ${monthLabel(month)}`,
        paymentMethod: pick(["CASH", "MOBILE_MONEY", "BANK_TRANSFER", "CHEQUE"]),
        receiptRef: `MSC-${pad(++miscSeq, 4)}`,
      });
    }
  }

  // ── Inventory: 33 items, opening counts, a year of purchases and truck/workshop issues ──
  type ItemDef = { name: string; category: InventoryCategory; unit: string; reorderLevel: number; unitCost: number; location: string };
  const itemDefs: ItemDef[] = [
    { name: "Tyre 11R22.5 Drive", category: "TYRE", unit: "pcs", reorderLevel: 8, unitCost: 420_000, location: "Tyre bay A" },
    { name: "Tyre 11R22.5 Trailer", category: "TYRE", unit: "pcs", reorderLevel: 8, unitCost: 380_000, location: "Tyre bay A" },
    { name: "Tyre 12R22.5 Steering", category: "TYRE", unit: "pcs", reorderLevel: 6, unitCost: 460_000, location: "Tyre bay A" },
    { name: "Tyre 315/80R22.5", category: "TYRE", unit: "pcs", reorderLevel: 6, unitCost: 520_000, location: "Tyre bay B" },
    { name: "Tyre 10.00-20 Bias", category: "TYRE", unit: "pcs", reorderLevel: 4, unitCost: 310_000, location: "Tyre bay B" },
    { name: "Tyre repair kit & tube", category: "TYRE", unit: "kit", reorderLevel: 10, unitCost: 25_000, location: "Tyre bay A" },
    { name: "Engine oil 15W-40 (20L)", category: "OIL_LUBRICANT", unit: "pail", reorderLevel: 10, unitCost: 210_000, location: "Oil store" },
    { name: "Gear oil 85W-140 (20L)", category: "OIL_LUBRICANT", unit: "pail", reorderLevel: 6, unitCost: 240_000, location: "Oil store" },
    { name: "Hydraulic oil ISO 68 (20L)", category: "OIL_LUBRICANT", unit: "pail", reorderLevel: 5, unitCost: 190_000, location: "Oil store" },
    { name: "Coolant concentrate (20L)", category: "OIL_LUBRICANT", unit: "pail", reorderLevel: 5, unitCost: 120_000, location: "Oil store" },
    { name: "Brake fluid DOT4 (1L)", category: "OIL_LUBRICANT", unit: "bottle", reorderLevel: 12, unitCost: 18_000, location: "Oil store" },
    { name: "Grease EP2 (5kg)", category: "OIL_LUBRICANT", unit: "tin", reorderLevel: 10, unitCost: 38_000, location: "Oil store" },
    { name: "Oil filter (HOWO/Shacman)", category: "SPARE_PART", unit: "pcs", reorderLevel: 12, unitCost: 28_000, location: "Spares rack 1" },
    { name: "Fuel filter primary", category: "SPARE_PART", unit: "pcs", reorderLevel: 12, unitCost: 32_000, location: "Spares rack 1" },
    { name: "Air filter element", category: "SPARE_PART", unit: "pcs", reorderLevel: 10, unitCost: 45_000, location: "Spares rack 1" },
    { name: "Brake pad set front", category: "SPARE_PART", unit: "set", reorderLevel: 8, unitCost: 145_000, location: "Spares rack 2" },
    { name: "Brake shoe set rear", category: "SPARE_PART", unit: "set", reorderLevel: 8, unitCost: 165_000, location: "Spares rack 2" },
    { name: "Clutch disc 430mm", category: "SPARE_PART", unit: "pcs", reorderLevel: 4, unitCost: 380_000, location: "Spares rack 3" },
    { name: "Clutch pressure plate", category: "SPARE_PART", unit: "pcs", reorderLevel: 4, unitCost: 420_000, location: "Spares rack 3" },
    { name: "Fan belt 8PK", category: "SPARE_PART", unit: "pcs", reorderLevel: 10, unitCost: 42_000, location: "Spares rack 2" },
    { name: "Wheel bearing kit", category: "SPARE_PART", unit: "kit", reorderLevel: 6, unitCost: 95_000, location: "Spares rack 3" },
    { name: "Air dryer cartridge", category: "SPARE_PART", unit: "pcs", reorderLevel: 8, unitCost: 65_000, location: "Spares rack 2" },
    { name: "Wheel spanner set", category: "TOOL", unit: "set", reorderLevel: 3, unitCost: 85_000, location: "Tool room" },
    { name: "Torque wrench 600Nm", category: "TOOL", unit: "pcs", reorderLevel: 2, unitCost: 240_000, location: "Tool room" },
    { name: "Tyre pressure gauge", category: "TOOL", unit: "pcs", reorderLevel: 5, unitCost: 25_000, location: "Tool room" },
    { name: "Jack hydraulic 20T", category: "TOOL", unit: "pcs", reorderLevel: 2, unitCost: 320_000, location: "Tool room" },
    { name: "LED work torch", category: "TOOL", unit: "pcs", reorderLevel: 6, unitCost: 35_000, location: "Tool room" },
    { name: "Ratchet straps 5T", category: "OTHER", unit: "pcs", reorderLevel: 12, unitCost: 22_000, location: "Yard store" },
    { name: "Container twist-lock set", category: "OTHER", unit: "set", reorderLevel: 10, unitCost: 55_000, location: "Yard store" },
    { name: "Reflective triangles", category: "OTHER", unit: "set", reorderLevel: 6, unitCost: 18_000, location: "Yard store" },
    { name: "First aid kit", category: "OTHER", unit: "kit", reorderLevel: 4, unitCost: 45_000, location: "Office store" },
    { name: "Fire extinguisher 6kg", category: "OTHER", unit: "pcs", reorderLevel: 4, unitCost: 70_000, location: "Yard store" },
    { name: "Wheel chocks", category: "OTHER", unit: "pair", reorderLevel: 8, unitCost: 20_000, location: "Yard store" },
  ];
  const lowStockTargets: Record<number, number> = { 0: 0, 6: 4, 12: 6, 15: 3, 21: 5, 27: 0 };
  const inactiveStockOffsets: Record<number, number> = { 13: 120, 26: 60 };

  const inventoryRows: Prisma.InventoryItemCreateManyInput[] = [];
  const stockRows: Prisma.StockMovementCreateManyInput[] = [];
  let stockSeq = 0;
  let poSeq = 0;
  let issueSeq = 0;
  const pushStock = (
    itemId: string,
    type: "IN" | "OUT" | "ADJUSTMENT",
    quantity: number,
    unitCost: number | null,
    date: Date,
    extra: { truckId?: string | null; reference?: string | null; notes?: string | null } = {},
  ) => {
    stockRows.push({
      id: `stm-${pad(++stockSeq, 5)}`,
      itemId,
      type,
      quantity,
      unitCost,
      truckId: extra.truckId ?? null,
      reference: extra.reference ?? null,
      notes: extra.notes ?? null,
      date,
      createdAt: date,
    });
  };
  const stockTrucks = truckSeeds.filter((t) => t.retireOffset === null);

  for (let i = 0; i < itemDefs.length; i++) {
    const def = itemDefs[i]!;
    const itemId = `itm-${pad(i + 1, 3)}`;
    const sku = `KD-${def.category.slice(0, 3)}-${pad(i + 1, 3)}`;
    const retiredOffset = inactiveStockOffsets[i] ?? null;
    const isActive = retiredOffset === null;
    const deactivatedKey = retiredOffset === null ? null : dayAgoKey(retiredOffset);
    const openingDate = ago(380 + i, 9);
    let stock = 0;
    let lastDate = openingDate;

    if (lowStockTargets[i] !== undefined) {
      // Low/out-of-stock items: stock is drawn down over the year to a planned closing count.
      const target = lowStockTargets[i]!;
      const issuePlan: number[] = [];
      for (let back = 11; back >= 1; back--) {
        const slowMover = def.category === "TOOL" || def.category === "OTHER";
        issuePlan.push(slowMover ? int(0, 2) : int(2, 5));
      }
      const scheduledIssues = issuePlan.reduce((sum, n) => sum + n, 0);
      const desiredCurrentIssue = target === 0 ? int(1, 3) : int(0, 2);
      const earlyPurchase = scheduledIssues + desiredCurrentIssue > 20 ? int(5, 12) : 0;
      const currentIssue = desiredCurrentIssue + earlyPurchase;
      const opening = scheduledIssues + desiredCurrentIssue + target;
      stock = opening;
      lastDate = openingDate;
      pushStock(itemId, "ADJUSTMENT", opening, def.unitCost, openingDate, { notes: "Opening stock count" });

      for (let back = 11; back >= 1; back--) {
        const month = monthKeyMonthsBack(back);
        const qty = issuePlan[11 - back] ?? 0;
        if (qty <= 0) continue;
        const key = monthDayKey(month, int(5, 25));
        const date = pastAt(key, int(9, 16), pick([0, 15, 30, 45]));
        const truck = chance(0.9) ? pick(stockTrucks) : null;
        pushStock(itemId, "OUT", -qty, def.unitCost, date, {
          truckId: truck?.id ?? null,
          reference: `ISS-${pad(++issueSeq, 5)}`,
          notes: truck ? `Issued to ${truck.plateNumber}` : "Workshop consumption",
        });
        stock -= qty;
        if (date > lastDate) lastDate = date;
      }
      if (earlyPurchase > 0) {
        const purchaseMonth = monthKeyMonthsBack(9);
        const date = monthDayPast(purchaseMonth, int(10, 22), 11, 0);
        pushStock(itemId, "IN", earlyPurchase, def.unitCost, date, {
          reference: `PO-${pad(++poSeq, 4)}`,
          notes: `Purchase — ${def.name}`,
        });
        stock += earlyPurchase;
        if (date > lastDate) lastDate = date;
      }
      if (currentIssue > 0) {
        const date = monthDayPast(CURRENT_MONTH, int(1, 26), int(9, 16), pick([0, 15, 30, 45]));
        const truck = chance(0.9) ? pick(stockTrucks) : null;
        pushStock(itemId, "OUT", -currentIssue, def.unitCost, date, {
          truckId: truck?.id ?? null,
          reference: `ISS-${pad(++issueSeq, 5)}`,
          notes: truck ? `Issued to ${truck.plateNumber}` : "Workshop consumption",
        });
        stock -= currentIssue;
        if (date > lastDate) lastDate = date;
      }
      if (stock !== target) throw new Error(`Low-stock plan for ${def.name} ended at ${stock}, expected ${target}.`);
    } else {
      const opening = def.reorderLevel * int(3, 5) + int(5, 20);
      stock = opening;
      pushStock(itemId, "ADJUSTMENT", opening, def.unitCost, openingDate, { notes: "Opening stock count" });
      for (let back = 11; back >= 0; back--) {
        const month = monthKeyMonthsBack(back);
        if (chance(0.34)) {
          const key = monthDayKey(month, int(2, 8));
          if (!deactivatedKey || key < deactivatedKey) {
            const qty = int(Math.max(6, def.reorderLevel), Math.max(12, def.reorderLevel * 2));
            const date = pastAt(key, int(9, 14), pick([0, 15, 30, 45]));
            pushStock(itemId, "IN", qty, def.unitCost, date, {
              reference: `PO-${pad(++poSeq, 4)}`,
              notes: `Purchase — ${def.name}`,
            });
            stock += qty;
            if (date > lastDate) lastDate = date;
          }
        }
        const fastMover = def.category === "TYRE" || def.category === "OIL_LUBRICANT" || def.category === "SPARE_PART";
        const issueCount = fastMover ? int(1, 2) : chance(0.55) ? 1 : 0;
        for (let n = 0; n < issueCount; n++) {
          const key = monthDayKey(month, int(10, 26));
          if (deactivatedKey && key >= deactivatedKey) continue;
          if (stock <= 0) continue;
          const desired = int(1, Math.max(2, Math.ceil(def.reorderLevel / 3)));
          const qty = Math.min(desired, stock);
          if (qty <= 0) continue;
          const date = pastAt(key, int(9, 16), pick([0, 15, 30, 45]));
          const truck = chance(0.9) ? pick(stockTrucks) : null;
          pushStock(itemId, "OUT", -qty, def.unitCost, date, {
            truckId: truck?.id ?? null,
            reference: `ISS-${pad(++issueSeq, 5)}`,
            notes: truck ? `Issued to ${truck.plateNumber}` : "Workshop consumption",
          });
          stock -= qty;
          if (date > lastDate) lastDate = date;
        }
      }
      if (isActive && stock <= def.reorderLevel) {
        const topUp = def.reorderLevel - stock + int(5, Math.max(8, def.reorderLevel));
        const date = monthDayPast(CURRENT_MONTH, 28, 11, 0);
        pushStock(itemId, "IN", topUp, def.unitCost, date, {
          reference: `PO-${pad(++poSeq, 4)}`,
          notes: `Top-up purchase — ${def.name}`,
        });
        stock += topUp;
        if (date > lastDate) lastDate = date;
      }
      if (stock < 0) throw new Error(`Stock for ${def.name} went negative.`);
    }

    inventoryRows.push({
      id: itemId,
      name: def.name,
      sku,
      category: def.category,
      unit: def.unit,
      quantity: stock,
      reorderLevel: def.reorderLevel,
      unitCost: def.unitCost,
      location: def.location,
      isActive,
      createdAt: openingDate,
      updatedAt: isActive ? lastDate : ago(retiredOffset!, 16),
    });
  }

  // ── Attendance: daily register for the year, with today's driver mix exactly set ──
  const attendanceRows: Prisma.AttendanceCreateManyInput[] = [];
  let attendanceSeq = 0;
  const attendanceMark = (employee: EmployeeSeed, offset: number, dayKey: string, status: AttendanceStatus, notes: string | null = null) => {
    const present = status === "PRESENT";
    attendanceRows.push({
      id: `att-${pad(++attendanceSeq, 5)}`,
      employeeId: employee.id,
      date: attendanceDate(offset),
      status,
      checkIn: present ? `${pad(int(6, 8))}:${pad(pick([0, 10, 15, 20, 25, 30, 40, 45, 50]))}` : null,
      checkOut: present ? `${pad(int(16, 19))}:${pad(pick([0, 10, 15, 20, 30, 40, 45, 50]))}` : null,
      notes,
      createdAt: pastAt(dayKey, int(19, 21), int(0, 45)),
    });
  };
  for (let offset = HISTORY_DAYS - 1; offset >= 0; offset--) {
    const dayKey = dayAgoKey(offset);
    const weekday = keyToUtc(dayKey).getUTCDay();
    for (const employee of employeeSeeds) {
      if (employee.status === "TERMINATED" && employee.terminationOffset !== null && offset <= employee.terminationOffset) continue;

      // Today's active drivers: 21 present, 1 absent, 1 leave, 1 off day and 1 not yet marked.
      if (offset === 0 && employee.role === "DRIVER" && employee.status === "ACTIVE") {
        if (employee.index === 24) continue;
        if (employee.index === 23) attendanceMark(employee, offset, dayKey, "OFF_DAY");
        else if (employee.index === 22) attendanceMark(employee, offset, dayKey, "LEAVE", "Annual leave");
        else if (employee.index === 21) attendanceMark(employee, offset, dayKey, "ABSENT", "No show — not yet explained");
        else attendanceMark(employee, offset, dayKey, "PRESENT");
        continue;
      }

      if (employee.status === "ON_LEAVE" && employee.leaveSinceOffset !== null && offset <= employee.leaveSinceOffset) {
        if (weekday === 0) attendanceMark(employee, offset, dayKey, "OFF_DAY");
        else attendanceMark(employee, offset, dayKey, "LEAVE", "On leave");
        continue;
      }

      if (employee.role === "DRIVER" && workedDriverDays.has(`${employee.id}|${dayKey}`)) {
        attendanceMark(employee, offset, dayKey, "PRESENT");
        continue;
      }

      const roll = rand();
      if (employee.role === "OFFICE") {
        if (weekday === 0) attendanceMark(employee, offset, dayKey, "OFF_DAY");
        else if (weekday === 6) {
          if (roll < 0.22) attendanceMark(employee, offset, dayKey, "PRESENT");
          else if (roll < 0.27) attendanceMark(employee, offset, dayKey, "ABSENT", "No show");
          else attendanceMark(employee, offset, dayKey, "OFF_DAY");
        } else if (roll < 0.94) attendanceMark(employee, offset, dayKey, "PRESENT");
        else if (roll < 0.98) attendanceMark(employee, offset, dayKey, "ABSENT", "No show");
        else attendanceMark(employee, offset, dayKey, "LEAVE", "Sick leave");
      } else if (employee.role === "MECHANIC") {
        if (weekday === 0) {
          if (roll < 0.12) attendanceMark(employee, offset, dayKey, "PRESENT");
          else attendanceMark(employee, offset, dayKey, "OFF_DAY");
        } else if (roll < (weekday === 6 ? 0.75 : 0.92)) attendanceMark(employee, offset, dayKey, "PRESENT");
        else if (roll < (weekday === 6 ? 0.9 : 0.97)) attendanceMark(employee, offset, dayKey, "ABSENT", "No show");
        else if (weekday === 6 && roll < 0.96) attendanceMark(employee, offset, dayKey, "OFF_DAY");
        else attendanceMark(employee, offset, dayKey, "LEAVE", "Sick leave");
      } else {
        if (weekday === 0) {
          if (roll < 0.10) attendanceMark(employee, offset, dayKey, "PRESENT");
          else if (roll < 0.92) attendanceMark(employee, offset, dayKey, "OFF_DAY");
          else if (roll < 0.97) attendanceMark(employee, offset, dayKey, "ABSENT", "No show");
          else attendanceMark(employee, offset, dayKey, "LEAVE", "Sick leave");
        } else if (weekday === 6) {
          if (roll < 0.78) attendanceMark(employee, offset, dayKey, "PRESENT");
          else if (roll < 0.86) attendanceMark(employee, offset, dayKey, "OFF_DAY");
          else if (roll < 0.93) attendanceMark(employee, offset, dayKey, "ABSENT", "No show");
          else attendanceMark(employee, offset, dayKey, "LEAVE", "Annual leave");
        } else if (roll < 0.88) attendanceMark(employee, offset, dayKey, "PRESENT");
        else if (roll < 0.94) attendanceMark(employee, offset, dayKey, "ABSENT", "No show");
        else attendanceMark(employee, offset, dayKey, "LEAVE", "Sick leave");
      }
    }
  }

  // ── Rented trailers: one per truck, from a few owners, 500k to 700k a month ──
  const trailerOwnerRows: Prisma.TrailerOwnerCreateManyInput[] = ["Mwanga Transport Co", "Kilimo Trailers Ltd", "Hassan Ally", "Lakeside Haulage"].map((name, i) => ({
    id: `towner-${i + 1}`,
    name,
    phone: `+25575500${pad(i + 1, 4)}`,
  }));
  const trailerRows: Prisma.TrailerCreateManyInput[] = truckRows.map((t, i) => ({
    id: `trailer-${pad(i + 1, 3)}`,
    plateNumber: `T${300 + i * 11} ${["DLH", "DKM", "DNB", "DPQ"][i % 4]}`,
    ownerId: trailerOwnerRows[i % trailerOwnerRows.length].id!,
    trailerType: i % 3 === 0 ? "Skeletal 20ft" : "Skeletal 40ft",
    capacityTons: [28, 31, 34][i % 3],
    monthlyRent: 500_000 + (i % 5) * 50_000,
    rentFrom: new Date("2026-01-01T00:00:00+03:00"),
  }));
  const trailerByTruck = new Map(truckRows.map((t, i) => [t.id as string, trailerRows[i].id as string]));

  // ── Insert everything in dependency order ──
  const jobRows: Prisma.JobCreateManyInput[] = jobSeeds.map((job) => ({
    id: job.id,
    jobNumber: job.jobNumber,
    customerId: job.customerId,
    pickupId: job.pickupId,
    dropoffId: job.dropoffId,
    containerSize: job.containerSize,
    containerNumber: job.containerNumber,
    reference: job.reference,
    status: job.status,
    scheduledAt: job.scheduledAt,
    startedAt: job.startedAt,
    deliveredAt: job.deliveredAt,
    truckId: job.truckId,
    trailerId: job.truckId ? trailerByTruck.get(job.truckId) ?? null : null,
    driverId: job.driverId,
    price: job.price,
    extraCharges: job.extraCharges,
    driverTripPay: job.driverTripPay,
    invoiceId: job.invoiceId,
    notes: job.notes,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  }));

  await db.location.createMany({ data: locationRows });
  await db.customer.createMany({ data: customerRows });
  await db.truck.createMany({ data: truckRows });
  await db.trailerOwner.createMany({ data: trailerOwnerRows });
  await db.trailer.createMany({ data: trailerRows });
  await db.employee.createMany({ data: employeeRows });
  await db.routeRate.createMany({ data: rateRows });
  await db.truckDocument.createMany({ data: docRows });
  await db.serviceRecord.createMany({ data: serviceRows });
  await db.inventoryItem.createMany({ data: inventoryRows });
  await insertChunks(invoiceRows, (chunk) => db.invoice.createMany({ data: chunk }));
  await insertChunks(payrollRows, (chunk) => db.payrollEntry.createMany({ data: chunk }));
  await insertChunks(jobRows, (chunk) => db.job.createMany({ data: chunk }));
  await insertChunks(paymentRows, (chunk) => db.payment.createMany({ data: chunk }));
  await insertChunks(creditRows, (chunk) => db.creditNote.createMany({ data: chunk }));
  await insertChunks(reminderRows, (chunk) => db.paymentReminder.createMany({ data: chunk }));
  await insertChunks(expenses, (chunk) => db.expense.createMany({ data: chunk }));
  await insertChunks(attendanceRows, (chunk) => db.attendance.createMany({ data: chunk }), 800);
  await insertChunks(stockRows, (chunk) => db.stockMovement.createMany({ data: chunk }));

  const invoiceStatuses = invoiceSeeds.reduce<Record<string, number>>((acc, inv) => {
    acc[inv.status] = (acc[inv.status] ?? 0) + 1;
    return acc;
  }, {});
  const todayJobs = jobSeeds.filter((job) => darDate(job.scheduledAt) === TODAY);
  const todayByStatus = todayJobs.reduce<Record<string, number>>((acc, job) => {
    acc[job.status] = (acc[job.status] ?? 0) + 1;
    return acc;
  }, {});
  const lowStockNames = inventoryRows.filter((item) => item.isActive && (item.reorderLevel ?? 0) > 0 && (item.quantity ?? 0) <= (item.reorderLevel ?? 0)).map((item) => item.name);
  const reminderCustomers = new Set(reminderRows.map((r) => r.customerId)).size;
  const promises = reminderRows.filter((r) => r.promisedDate);
  const brokenPromises = promises.filter((r) => r.promisedDate! < todayStart).length;
  console.log("Seed complete — demo data ready:");
  console.log(`  locations ${locationRows.length}, customers ${customerRows.length}, trucks ${truckRows.length}, employees ${employeeRows.length}`);
  console.log(`  route rates ${rateRows.length}, truck documents ${docRows.length}, service records ${serviceRows.length}`);
  console.log(`  jobs ${jobRows.length} (delivered ${jobRows.filter((j) => j.status === "DELIVERED").length}, cancelled ${jobRows.filter((j) => j.status === "CANCELLED").length}, today ${todayJobs.length} ${JSON.stringify(todayByStatus)})`);
  console.log(`  invoices ${invoiceRows.length} ${JSON.stringify(invoiceStatuses)}, payments ${paymentRows.length}, credit notes ${creditRows.length}`);
  console.log(`  payment reminders ${reminderRows.length} for ${reminderCustomers} customers (promises ${promises.length}, broken ${brokenPromises})`);
  console.log(`  payroll entries ${payrollRows.length}, expenses ${expenses.length}, attendance ${attendanceRows.length}`);
  console.log(`  inventory items ${inventoryRows.length}, stock movements ${stockRows.length}, low/out active items ${lowStockNames.length} (${lowStockNames.join(", ")})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });