import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

export type Flash = { ok?: string; error?: string };

/** Go back to a page with a one-line success or error message in the URL. */
export function flash(path: string, kind: "ok" | "error", message: string): never {
  revalidatePath(path);
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}
