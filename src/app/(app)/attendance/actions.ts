"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCapability } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { parseDayOnly, todayInputValue } from "@/lib/jobs";

const STATUSES = ["PRESENT", "ABSENT", "LEAVE", "OFF_DAY"] as const;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveAttendance(formData: FormData) {
  await requireCapability("attendance:edit");
  const dateStr = String(formData.get("date") ?? "");
  const date = parseDayOnly(dateStr);
  const back = (kind: "ok" | "error", msg: string): never => {
    revalidatePath("/attendance");
    redirect(`/attendance?${new URLSearchParams({ ...(date ? { date: dateStr } : {}), [kind]: msg })}`);
  };
  if (!date) return back("error", "Pick a valid date.");
  if (dateStr > todayInputValue()) return back("error", "You cannot record attendance for a future day.");

  const ids = formData.getAll("employeeId").map(String);
  const employees = await db.employee.findMany({ where: { id: { in: ids }, status: { not: "TERMINATED" } }, select: { id: true } });
  const valid = new Set(employees.map((e) => e.id));
  const ops = [];
  for (const id of ids) {
    if (!valid.has(id)) continue;
    const status = String(formData.get(`status_${id}`) ?? "");
    if (!status) continue; // left as "Not recorded"
    if (!(STATUSES as readonly string[]).includes(status)) return back("error", "Unknown attendance status.");
    const rawIn = String(formData.get(`in_${id}`) ?? "").trim();
    const rawOut = String(formData.get(`out_${id}`) ?? "").trim();
    if ((rawIn && !TIME.test(rawIn)) || (rawOut && !TIME.test(rawOut))) return back("error", "Times must look like 07:30.");
    const present = status === "PRESENT";
    const data = {
      status: status as (typeof STATUSES)[number],
      checkIn: present && rawIn ? rawIn : null,
      checkOut: present && rawOut ? rawOut : null,
      notes: String(formData.get(`notes_${id}`) ?? "").trim().slice(0, 200) || null,
    };
    ops.push(db.attendance.upsert({ where: { employeeId_date: { employeeId: id, date } }, create: { employeeId: id, date, ...data }, update: data }));
  }
  if (ops.length === 0) return back("error", "Nothing to save. Pick a status for at least one person.");
  await db.$transaction(ops);
  return back("ok", `Attendance saved for ${ops.length} ${ops.length === 1 ? "person" : "people"}.`);
}
