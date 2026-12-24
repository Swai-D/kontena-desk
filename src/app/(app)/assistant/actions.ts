"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/session";
import { db } from "@/lib/db";

/** Deletes one of the signed-in person's own conversations. Nobody can delete anyone else's. */
export async function deleteConversation(formData: FormData): Promise<void> {
  const user = await requireAccess("/assistant");
  const id = String(formData.get("id") ?? "");
  await db.aiConversation.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/assistant");
  redirect("/assistant");
}
