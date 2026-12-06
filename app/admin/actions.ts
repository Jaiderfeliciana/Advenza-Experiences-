"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, endSession, isSignedIn, startSession } from "@/lib/auth";
import {
  addBooking, deleteBooking, setStatus, SOURCES, STATUSES, updateBooking,
  type BookingInput, type BookingSource, type BookingStatus,
} from "@/lib/db";

export async function login(_: unknown, form: FormData): Promise<{ error: string } | undefined> {
  if (checkPassword(String(form.get("password") || ""))) {
    await startSession();
    redirect("/admin");
  }
  await new Promise((r) => setTimeout(r, 800)); // slow down password guessing
  return { error: "Wrong password." };
}

export async function logout() {
  await endSession();
  redirect("/admin");
}

async function guard() {
  if (!(await isSignedIn())) redirect("/admin");
}

export async function changeStatus(form: FormData) {
  await guard();
  const id = Number(form.get("id"));
  const status = String(form.get("status")) as BookingStatus;
  if (id > 0 && STATUSES.includes(status)) await setStatus(id, status);
  revalidatePath("/admin");
}

export async function removeBooking(form: FormData) {
  await guard();
  const id = Number(form.get("id"));
  if (id > 0) await deleteBooking(id);
  revalidatePath("/admin");
}

export type SaveState = { error?: string } | undefined;

/** Add or edit a booking from the admin form. */
export async function saveBooking(_: SaveState, form: FormData): Promise<SaveState> {
  await guard();
  const str = (k: string, max = 300) => String(form.get(k) ?? "").trim().slice(0, max);
  const id = Number(form.get("id")) || 0;
  const priceRaw = str("price", 12).replace(/[$,\s]/g, "");
  const b: BookingInput = {
    status: (STATUSES.includes(str("status") as BookingStatus) ? str("status") : "confirmed") as BookingStatus,
    source: (SOURCES.some((x) => x.key === str("source")) ? str("source") : "manual") as BookingSource,
    price: priceRaw === "" ? null : Number(priceRaw),
    service: str("service", 80),
    vehicle: str("vehicle", 60),
    date: str("date", 10),
    time: str("time", 5),
    pickup: str("pickup", 200),
    dropoff: str("dropoff", 200),
    pax: Math.floor(Number(str("pax", 4))),
    airline: str("airline", 80),
    flight: str("flight", 20).toUpperCase(),
    activities: str("activities", 1500),
    name: str("name", 120),
    email: str("email", 200),
    phone: str("phone", 40),
    notes: str("notes", 2000),
  };
  const missing: string[] = [];
  if (!b.service) missing.push("service");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) missing.push("date");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) missing.push("time");
  if (!(b.pax >= 1 && b.pax <= 99)) missing.push("passengers");
  if (b.price !== null && !(b.price >= 0 && b.price < 1e7)) missing.push("a valid price");
  if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) missing.push("a valid email (or leave it empty)");
  if (missing.length) return { error: `Please fill in: ${missing.join(", ")}.` };

  let savedId = id;
  try {
    if (id) await updateBooking(id, b);
    else savedId = await addBooking(b);
  } catch (e) {
    console.error("Saving booking failed", e);
    return { error: "Couldn't save the booking. Try again in a moment." };
  }
  revalidatePath("/admin");
  redirect(`/admin?view=calendar&day=${b.date}&open=${savedId}`);
}

/** Sends a test alert to the ntfy app on the owner's phone. */
export async function sendTestAlert(_: unknown): Promise<{ ok?: boolean; error?: string }> {
  await guard();
  const { pushTest } = await import("@/lib/push");
  try {
    await pushTest();
    return { ok: true };
  } catch (e) {
    console.error("Test alert failed", e);
    return { error: "Couldn't send it just now. Try again in a minute." };
  }
}
