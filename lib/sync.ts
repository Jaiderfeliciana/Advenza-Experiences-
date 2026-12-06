import "server-only";
import { createHash } from "node:crypto";
import { niceTime, shortVehicle } from "./booking-text";
import {
  addImported, getBookingByRef, getSettings, listFrom, listUnanswered, setSetting, SOURCES, updateBooking, setStatus,
  type Booking, type BookingInput,
} from "./db";
import { pushNewBooking } from "./push";
import { parseViatorEmail } from "./viator";

/** Today in Aruba (UTC-4, no daylight saving), as YYYY-MM-DD. */
const arubaDay = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date(Date.now() + offsetDays * 86400000));

export type ImportResult = { result: "added" | "updated" | "cancelled" | "exists" | "past" | "not-found" | "ignored"; id?: number; ref?: string };

/** Adds, updates or cancels a booking from one Viator email. Safe to send the same email twice. */
export async function importViatorEmail(subject: string, body: string, origin = ""): Promise<ImportResult> {
  const v = parseViatorEmail(subject, body);
  if (v.kind === "other" || !v.ref) return { result: "ignored" };
  const existing = await getBookingByRef(v.ref);

  if (v.kind === "cancellation") {
    if (!existing) return { result: "not-found", ref: v.ref };
    if (existing.status !== "cancelled") await setStatus(existing.id, "cancelled");
    return { result: "cancelled", id: existing.id, ref: v.ref };
  }

  if (v.kind === "amendment" && existing) {
    const note = `Viator change (${arubaDay()}): ${v.changes.join(" ") || "see the Viator email."}`;
    await updateBooking(existing.id, {
      ...toInput(existing),
      date: v.newDate || existing.date,
      pickup: v.pickup || existing.pickup,
      phone: v.phone || existing.phone,
      pax: v.pax || existing.pax,
      status: existing.status === "cancelled" ? "cancelled" : "new", // flag it so the owner looks at the change
      notes: [existing.notes, note].filter(Boolean).join("\n"),
    });
    return { result: "updated", id: existing.id, ref: v.ref };
  }

  if (existing) return { result: "exists", id: existing.id, ref: v.ref };

  const date = v.newDate || v.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { result: "ignored", ref: v.ref };
  if (date < arubaDay(-1)) return { result: "past", ref: v.ref };

  const timeNote = v.timeFrom === "viator" ? ""
    : v.timeFrom === "guest note" ? `Pickup time ${niceTime(v.time)} is taken from the guest's note. Please confirm it.`
      : "Viator gave no pickup time: it's set to 9:00 AM. Contact the guest and change it.";
  const notes = [
    `Viator booking ${v.ref}${v.option ? ` · ${v.option}` : ""}`,
    v.travelers && `Travelers: ${v.travelers}`,
    v.special && `Guest's note: ${v.special}`,
    !v.pickup && "Pickup not chosen yet; Viator will ask the guest.",
    timeNote,
  ].filter(Boolean).join("\n");

  const id = await addImported({
    status: "new", source: "viator", price: v.price, service: v.service, vehicle: v.vehicle, date,
    time: v.time || "09:00", pickup: v.pickup, dropoff: "", pax: v.pax || 1, airline: "", flight: "", activities: "",
    name: v.name, email: v.email, phone: v.phone, notes,
  }, v.ref);
  if (id) {
    await pushNewBooking(id, { service: v.service, date, time: v.time || "09:00", name: v.name, pax: v.pax || 1, pickup: v.pickup }, "viator", `${origin}/admin`)
      .catch((e) => console.error("Phone alert failed", e));
  }
  return id ? { result: "added", id, ref: v.ref } : { result: "exists", ref: v.ref };
}

const toInput = (b: Booking): BookingInput => ({
  status: b.status, source: b.source, price: b.price, service: b.service, vehicle: b.vehicle, date: b.date, time: b.time,
  pickup: b.pickup, dropoff: b.dropoff, pax: b.pax, airline: b.airline, flight: b.flight, activities: b.activities,
  name: b.name, email: b.email, phone: b.phone, notes: b.notes,
});

export type CalendarEvent = {
  id: number; title: string; start: string; end: string; location: string; description: string; color: string; sig: string;
  remind: number;
  /** A booking a guest made (website, WhatsApp button, Viator) in the last 2 days that is still New: the script alerts the owner once. */
  alert: boolean;
};

const sourceLabel = (s: string) => SOURCES.find((x) => x.key === s)?.label || s;

/** The bookings as Google Calendar events, from a week ago on. Cancelled bookings are left out (their events get removed). */
export async function calendarEvents(origin: string): Promise<{ from: string; events: CalendarEvent[] }> {
  const from = arubaDay(-7);
  const events = (await listFrom(from)).filter((b) => b.status !== "cancelled").map((b) => {
    const mins = /airport|transfer/i.test(b.service) ? 60 : /tour|hopping|experience/i.test(b.service) ? 180 : 120;
    const start = new Date(`${b.date}T${b.time || "09:00"}:00-04:00`);
    const end = new Date(start.getTime() + mins * 60000);
    const title = `${b.status === "new" ? "NEW · " : ""}${b.service} · ${b.name || "No name"} (${b.pax}) · ${shortVehicle(b.vehicle)}`;
    const description = [
      ["Status", b.status === "new" ? "New: check it in the admin panel" : b.status[0].toUpperCase() + b.status.slice(1)],
      ["Vehicle", b.vehicle], ["Passengers", String(b.pax)], ["Pickup", b.pickup], ["Drop-off", b.dropoff],
      ["Flight", [b.airline, b.flight].filter(Boolean).join(" ")], ["Activities", b.activities],
      ["Customer", b.name], ["Phone", b.phone], ["Email", b.email], ["Price", b.price != null ? `$${b.price}` : ""],
      ["Booked via", sourceLabel(b.source) + (b.ref ? ` (${b.ref})` : "")], ["Notes", b.notes],
    ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n")
      + `\n\nOpen in the admin panel: ${origin}/admin?view=calendar&day=${b.date}&open=${b.id}\nReference #${b.id}`;
    const e = {
      id: b.id, title, start: start.toISOString(), end: end.toISOString(), location: b.pickup, description,
      color: b.status === "new" ? "5" : b.status === "completed" ? "8" : "",
      remind: b.status === "completed" ? 0 : 30, // pop-up on the phone this many minutes before the ride (0 = none)
    };
    const alert = b.status === "new" && ["website", "whatsapp", "viator"].includes(b.source)
      && Date.now() - new Date(b.created_at).getTime() < 2 * 86400000;
    return { ...e, sig: createHash("sha1").update(JSON.stringify(e)).digest("hex").slice(0, 16), alert };
  });
  return { from, events };
}

/**
 * Rings the phone again for a new booking nobody has confirmed or deleted yet: about 5 and 10 minutes
 * after it came in. Runs each time the Google script checks in (every 5 minutes).
 */
export async function remindUnanswered(origin: string) {
  const list = await listUnanswered(16);
  if (!list.length) return;
  const done = await getSettings();
  for (const b of list) {
    const age = (Date.now() - new Date(b.created_at).getTime()) / 60000;
    const sent = Number(done[`realert:${b.id}`]?.v || 0);
    if ((sent === 0 && age >= 4) || (sent === 1 && age >= 9)) {
      await setSetting(`realert:${b.id}`, String(sent + 1));
      await pushNewBooking(b.id, b, b.source, `${origin}/admin`, true).catch((e) => console.error("Repeat alert failed", e));
    }
  }
}
