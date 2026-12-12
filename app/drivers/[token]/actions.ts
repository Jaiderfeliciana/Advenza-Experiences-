"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { dbConfigured, getBooking, setStatus } from "@/lib/db";
import { validDriversToken } from "@/lib/drivers";
import { pushDriverAction } from "@/lib/push";

/**
 * A driver confirms or deletes a trip from the drivers page. "Delete" cancels the booking
 * (it leaves the drivers' list, and the owner can still see and restore it in the admin panel).
 */
export async function driverTrip(form: FormData) {
  const token = String(form.get("token") || "");
  const id = Number(form.get("id"));
  const act = String(form.get("act") || "");
  if (!dbConfigured || !(id > 0) || !["confirm", "delete"].includes(act) || !(await validDriversToken(token))) return;
  const b = await getBooking(id);
  if (!b || b.status === "cancelled" || b.status === "completed") return;
  if (act === "confirm" && b.status === "confirmed") return;
  await setStatus(id, act === "confirm" ? "confirmed" : "cancelled");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") || "https"}://${h.get("x-forwarded-host") || h.get("host")}`;
  await pushDriverAction(id, b, act === "confirm", `${origin}/admin`).catch((e) => console.error("Driver push failed:", e));
  revalidatePath(`/drivers/${token}`);
}
