"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

/** Hide or show the "Getting started" checklist on the signed-in person's own dashboard. */
export async function setChecklistHidden(formData: FormData) {
  const user = await requireUser();
  const hidden = formData.get("hidden") === "1";
  await db.user.update({ where: { id: user.id }, data: { checklistHidden: hidden } });
  revalidatePath("/");
}

/** From the Help page: bring the checklist back and go straight to the dashboard. */
export async function showChecklist() {
  const user = await requireUser();
  await db.user.update({ where: { id: user.id }, data: { checklistHidden: false } });
  revalidatePath("/");
  redirect("/");
}
