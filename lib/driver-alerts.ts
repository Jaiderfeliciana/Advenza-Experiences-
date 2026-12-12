import "server-only";
import { driversTopic } from "./auth";
import { driverNote, niceDate, niceTime, shortVehicle, tripsMessage, tripsOf } from "./booking-text";
import type { Booking } from "./db";
import { driversPath, driversVersion } from "./drivers";
import { sendTo } from "./push";

/** The public site address, for the "open the list" tap on a drivers' alert. */
export const siteOrigin = () =>
  (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://advenza-experiences.vercel.app")).replace(/\/$/, "");

export const arubaDay = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date(Date.now() + offset * 86400000));

export const currentDriversTopic = async () => driversTopic(await driversVersion());

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const when = (b: Pick<Booking, "date" | "time">) => `${niceDate(b.date, { weekday: "short", day: "numeric", month: "short" })} ${niceTime(b.time)}`;

function details(b: Booking) {
  const flight = [b.airline, b.flight].filter(Boolean).join(" ");
  return [
    `${when(b)} · ${b.service}${b.vehicle ? ` · ${shortVehicle(b.vehicle)}` : ""}`,
    `💵 ${b.price != null ? usd(b.price) : "Price to be confirmed"}`,
    `👤 ${b.name || "No name"} (${b.pax} pax)${b.phone ? ` · ${b.phone}` : ""}`,
    `📍 ${b.pickup || "Pickup to be confirmed"}${b.dropoff ? ` → ${b.dropoff}` : ""}`,
    flight && `✈️ ${flight}`,
    b.activities && `🗺 ${b.activities}`,
    b.email && `✉️ ${b.email}`,
    driverNote(b.notes) && `📝 ${driverNote(b.notes)}`,
    b.status === "new" && "⚠️ Not confirmed yet",
  ].filter(Boolean).join("\n");
}

const tripKey = (b: Booking) => [b.date, b.time, b.service, b.vehicle, b.pickup, b.dropoff, b.pax, b.airline, b.flight, b.name, b.phone, b.price].join("|");

const active = (b: Booking | null) => (b && b.status !== "cancelled" && b.status !== "completed" ? b : null);

/**
 * Pops up on the drivers' phones (ntfy) when a trip is added, changed, confirmed or cancelled.
 * `before` / `after` are the booking before and after the change (null when it did not exist).
 * Never throws: a failed alert must not stop a booking from saving.
 */
export async function alertDrivers(before: Booking | null, after: Booking | null) {
  try {
    const was = active(before), now = active(after);
    let title = "";
    let b: Booking;
    if (!was && now) {
      if (before?.status === "completed") return;
      title = before ? `♻️ Trip #${now.id} is back on` : `🆕 New trip #${now.id}`;
      b = now;
    } else if (was && !now) {
      if (after?.status === "completed") return;
      title = `❌ Trip #${was.id} cancelled`;
      b = was;
    } else if (was && now) {
      if (tripKey(was) !== tripKey(now)) {
        const moved = was.date !== now.date || was.time !== now.time;
        title = `✏️ Trip #${now.id} changed${moved ? ` (was ${when(was)})` : ""}`;
      } else if (was.status === "new" && now.status === "confirmed") title = `✅ Trip #${now.id} confirmed`;
      else return;
      b = now;
    } else return;
    if (b.date < arubaDay()) return; // edits to old trips are not news for the drivers
    await sendTo(await currentDriversTopic(), title, details(b), { click: `${siteOrigin()}${await driversPath()}`, tags: ["oncoming_automobile"] });
  } catch (e) {
    console.error("Drivers alert failed:", e);
  }
}

/** One day's trips as a drivers' alert (the morning and evening lists). */
export async function sendDayList(day: string, label: string, all: Booking[]) {
  const trips = tripsOf(all, day);
  const body = tripsMessage(day, trips).replace(/\*/g, "").split("\n").slice(1).join("\n").trim();
  await sendTo(await currentDriversTopic(), `🚐 ${label}: ${trips.length} trip${trips.length === 1 ? "" : "s"}`, body || "No trips.", {
    click: `${siteOrigin()}${await driversPath()}`,
    tags: ["oncoming_automobile"],
  });
  return trips.length;
}
