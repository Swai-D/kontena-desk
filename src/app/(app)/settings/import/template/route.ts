import { can } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { isImportType, templateCsv } from "@/lib/import-catalog";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!can(user.role, "import:edit")) return new Response("Not allowed.", { status: 403 });

  const type = new URL(req.url).searchParams.get("type") ?? "";
  if (!isImportType(type)) return new Response("Unknown import type.", { status: 400 });

  return new Response(templateCsv(type), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="kontena-import-${type}-template.csv"`,
      "cache-control": "no-store",
    },
  });
}
