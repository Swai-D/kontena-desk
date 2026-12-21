import { z } from "zod";

/** Optional text field: blank becomes null. */
export const optionalText = z
  .string()
  .trim()
  .max(200, "That value is too long.")
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

/** Optional email: blank becomes null, otherwise it must be a valid address. */
export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

/** Whole shillings, entered with or without thousands separators. */
export const tzsAmount = z
  .string()
  .trim()
  .transform((v) => v.replace(/[,\s]/g, ""))
  .refine((v) => /^\d+$/.test(v), "Enter the price in whole shillings, for example 150000.")
  .transform(Number)
  .refine((n) => n >= 1, "Price must be more than 0.")
  .refine((n) => n <= 100_000_000, "That price looks too high.");
