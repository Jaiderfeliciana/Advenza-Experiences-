"use server";

import { revalidatePath } from "next/cache";
import { suggestPrice } from "@/lib/booking-text";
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
    partner_id: Number(form.get("partner_id")) > 0 ? Number(form.get("partner_id")) : null,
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

export type QuickAddState = { error?: string; fill?: Record<string, string> } | undefined;

/**
 * Paste a WhatsApp chat, get a booking: Claude reads the message and the booking is added at once
 * (marked New and WhatsApp, with what the message left out in the notes). Without a date it can't go
 * on the calendar, so the form is filled in instead.
 */
export async function quickAddFromMessage(_: QuickAddState, form: FormData): Promise<QuickAddState> {
  await guard();
  const text = String(form.get("message") ?? "").trim().slice(0, 20000);
  if (!text) return { error: "Paste the WhatsApp message first." };
  const { extractBooking } = await import("@/lib/ai-booking");
  const x = await extractBooking(text);
  if (!x) return { error: "No booking found in that message. Fill the form in by hand." };

  const fill = Object.fromEntries(Object.entries({ ...x, pax: x.pax ? String(x.pax) : "", missing: "", by: "" }).filter(([, v]) => v)) as Record<string, string>;
  if (!x.date) return { error: "The message has no date (like \"Dec 24\" or \"tomorrow\"). Add the date to the message and press Save booking again.", fill };

  const notes = [
    x.notes,
    !x.time && "No pickup time in the message: it's set to 9:00 AM. Ask the guest and change it.",
    x.missing.length ? `Not in the message: ${x.missing.join(", ")}.` : "",
    `Added from a pasted WhatsApp message${x.by === "ai" ? " (read by AI)" : ""}: check the details.`,
  ].filter(Boolean).join("\n");
  const withMessage = `${notes}\n\nGuest's message:\n${text}`.slice(0, 2000);

  let id: number;
  try {
    id = await addBooking({
      status: "new", source: "whatsapp", price: suggestPrice(x.service, x.vehicle, Math.min(99, Math.max(1, x.pax || 1))), service: x.service.slice(0, 80), vehicle: x.vehicle.slice(0, 60),
      date: x.date, time: x.time || "09:00", pickup: x.pickup.slice(0, 200), dropoff: x.dropoff.slice(0, 200),
      pax: Math.min(99, Math.max(1, x.pax || 1)), airline: x.airline.slice(0, 80), flight: x.flight.slice(0, 20).toUpperCase(),
      activities: x.activities.slice(0, 1500), name: x.name.slice(0, 120), email: x.email.slice(0, 200),
      phone: x.phone.slice(0, 40), notes: withMessage,
    });
  } catch (e) {
    console.error("Quick add failed", e);
    return { error: "Couldn't save the booking. Try again in a moment.", fill };
  }
  revalidatePath("/admin");
  redirect(`/admin?view=calendar&day=${x.date}&open=${id}`);
}


/**
 * Reads a booking's saved email again (with the improved reader) and fills in what is still empty:
 * client name, phone, email, pickup, drop-off, flight, passengers, and a date or time that was only a placeholder.
 */
export async function rereadEmail(form: FormData) {
  await guard();
  const id = Number(form.get("id"));
  const { getBooking } = await import("@/lib/db");
  const { extractBooking } = await import("@/lib/ai-booking");
  const b = id > 0 ? await getBooking(id) : null;
  const at = b ? b.notes.indexOf("\nEmail:\n") : -1;
  if (!b || at < 0) return;
  const x = await extractBooking(b.notes.slice(at + 8));
  if (!x) return;
  const fill = (old: string, found: string) => old.trim() || found.trim();
  const dateWasPlaceholder = b.notes.includes("it's set to today");
  const timeWasPlaceholder = b.notes.includes("it's set to 9:00 AM");
  const pax = b.pax <= 1 && x.pax > 1 ? Math.min(99, x.pax) : b.pax;
  const service = b.service;
  const vehicle = b.vehicle;
  const oldSuggested = suggestPrice(b.service, b.vehicle, b.pax);
  const price = b.price == null || b.price === oldSuggested ? suggestPrice(service, vehicle, pax) ?? b.price : b.price;
  await updateBooking(id, {
    status: b.status, source: b.source, price, service, vehicle,
    date: dateWasPlaceholder && x.date ? x.date : b.date,
    time: timeWasPlaceholder && x.time ? x.time : b.time,
    pickup: fill(b.pickup, x.pickup).slice(0, 200), dropoff: fill(b.dropoff, x.dropoff).slice(0, 200), pax,
    airline: fill(b.airline, x.airline).slice(0, 80), flight: fill(b.flight, x.flight).slice(0, 20).toUpperCase(),
    activities: fill(b.activities, x.activities).slice(0, 1500),
    name: fill(b.name, x.name).slice(0, 120), email: fill(b.email, x.email || "").slice(0, 200), phone: fill(b.phone, x.phone).slice(0, 40),
    notes: b.notes,
  });
  revalidatePath("/admin");
}
