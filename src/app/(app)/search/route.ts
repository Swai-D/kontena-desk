import { NextResponse, type NextRequest } from "next/server";
import { canAccess } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { enumLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export type SearchHit = { group: string; href: string; title: string; detail: string; icon: string };

const PER_GROUP = 5;
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Records matching what was typed. Each kind is only searched if the user may open it. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ hits: [] });

  const has = { contains: q, mode: "insensitive" as const };
  const may = (path: string) => canAccess(user.role, path);

  const [jobs, trucks, customers, invoices, staff] = await Promise.all([
    may("/jobs")
      ? db.job.findMany({
          where: { OR: [{ jobNumber: has }, { containerNumber: has }, { reference: has }, { customer: { name: has } }] },
          include: { customer: true },
          orderBy: { scheduledAt: "desc" },
          take: PER_GROUP,
        })
      : [],
    may("/trucks") ? db.truck.findMany({ orderBy: { plateNumber: "asc" } }) : [],
    may("/customers") ? db.customer.findMany({ where: { name: has }, orderBy: { name: "asc" }, take: PER_GROUP }) : [],
    may("/invoices")
      ? db.invoice.findMany({ where: { OR: [{ number: has }, { customer: { name: has } }] }, include: { customer: true }, orderBy: { issueDate: "desc" }, take: PER_GROUP })
      : [],
    may("/staff") ? db.employee.findMany({ where: { OR: [{ fullName: has }, { phone: has }] }, orderBy: { fullName: "asc" }, take: PER_GROUP }) : [],
  ]);

  const hits: SearchHit[] = [
    ...jobs.map((j) => ({ group: "Jobs", href: `/jobs/${j.id}`, title: [j.jobNumber, j.containerNumber].filter(Boolean).join(" · "), detail: `${j.customer.name} · ${enumLabel(j.status)}`, icon: "package" })),
    // Plates are typed with and without spaces, so compare letters and digits only.
    ...trucks
      .filter((t) => plain(q) && plain(t.plateNumber).includes(plain(q)))
      .slice(0, PER_GROUP)
      .map((t) => ({ group: "Trucks", href: `/trucks/${t.id}`, title: t.plateNumber, detail: enumLabel(t.status), icon: "truck" })),
    ...customers.map((c) => ({ group: "Customers", href: `/customers?q=${encodeURIComponent(c.name)}`, title: c.name, detail: c.phone ?? "Customer", icon: "buildings" })),
    ...invoices.map((i) => ({ group: "Invoices", href: `/invoices/${i.id}`, title: i.number, detail: i.customer.name, icon: "receipt" })),
    ...staff.map((e) => ({ group: "Staff", href: `/staff/${e.id}`, title: e.fullName, detail: enumLabel(e.role), icon: "user" })),
  ];
  return NextResponse.json({ hits }, { headers: { "Cache-Control": "no-store" } });
}
