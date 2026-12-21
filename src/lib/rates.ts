import { db } from "@/lib/db";
import type { ContainerSize } from "@/generated/prisma/client";

export type RateMatch = { id: string; price: number; source: "customer" | "standard" };

/**
 * The price for moving one container from A to B.
 * A rate agreed with that customer wins over the standard rate; null if there is no rate.
 */
export async function findRate(input: {
  fromId: string;
  toId: string;
  containerSize: ContainerSize;
  customerId?: string | null;
}): Promise<RateMatch | null> {
  const rates = await db.routeRate.findMany({
    where: {
      fromId: input.fromId,
      toId: input.toId,
      containerSize: input.containerSize,
      isActive: true,
      OR: [{ customerId: null }, ...(input.customerId ? [{ customerId: input.customerId }] : [])],
    },
    orderBy: { effectiveFrom: "desc" },
  });
  const specific = rates.find((r) => r.customerId !== null);
  if (specific) return { id: specific.id, price: specific.price, source: "customer" };
  const standard = rates[0];
  return standard ? { id: standard.id, price: standard.price, source: "standard" } : null;
}
