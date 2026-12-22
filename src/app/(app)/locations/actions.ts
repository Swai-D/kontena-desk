"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/session";
import { flash } from "@/lib/flash";
import { parseCoordinates } from "@/lib/geo";
import { optionalText } from "@/lib/validation";

const PAGE = "/locations";

const schema = z.object({
  name: z.string().trim().min(2, "Enter a location name.").max(100),
  area: optionalText,
  type: z.enum(["PORT", "DEPOT", "ICD", "CFS", "YARD", "OTHER"], "Pick a location type."),
  coordinates: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || parseCoordinates(v) !== null, "Coordinates should look like -6.8327, 39.2925."),
});

/** The form's single "coordinates" box becomes the two database columns. */
function toData<T extends { coordinates: string }>({ coordinates, ...rest }: T) {
  const p = parseCoordinates(coordinates);
  return { ...rest, latitude: p?.[0] ?? null, longitude: p?.[1] ?? null };
}

async function nameTaken(name: string, excludeId?: string) {
  return db.location.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(excludeId ? { id: { not: excludeId } } : {}) },
  });
}

export async function addLocation(formData: FormData): Promise<void> {
  await requireCapability("locations:edit");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(PAGE, "error", parsed.error.issues[0].message);
  if (await nameTaken(parsed.data.name)) flash(PAGE, "error", "A location with that name already exists.");
  await db.location.create({ data: toData(parsed.data) });
  flash(PAGE, "ok", `${parsed.data.name} was added.`);
}

export async function updateLocation(formData: FormData): Promise<void> {
  await requireCapability("locations:edit");
  const parsed = schema.extend({ id: z.string() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(PAGE, "error", parsed.error.issues[0].message);
  const { id, ...data } = parsed.data;
  if (await nameTaken(data.name, id)) flash(PAGE, "error", "A location with that name already exists.");
  if (!(await db.location.findUnique({ where: { id } }))) flash(PAGE, "error", "Location not found.");
  await db.location.update({ where: { id }, data: toData(data) });
  flash(PAGE, "ok", `${data.name} was updated.`);
}

export async function setLocationActive(formData: FormData): Promise<void> {
  await requireCapability("locations:edit");
  const parsed = z.object({ id: z.string(), active: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) flash(PAGE, "error", "Something went wrong.");
  const location = await db.location.findUnique({ where: { id: parsed.data.id } });
  if (!location) flash(PAGE, "error", "Location not found.");
  const active = parsed.data.active === "true";
  await db.location.update({ where: { id: location.id }, data: { isActive: active } });
  flash(PAGE, "ok", `${location.name} was ${active ? "re-activated" : "deactivated"}.`);
}
