// Shared by the admin panel (server and browser). No secrets here.

export const ADMIN_SERVICES = [
  "Airport Transfer", "VIP Transfer", "Premium Transportation", "Island Tour", "Private Tour",
  "Private Night Tour", "Bar Hopping", "Pariba Experience",
];

export const FLEET: { name: string; short: string; seats: number }[] = [
  { name: "Chevrolet Suburban", short: "Suburban", seats: 6 },
  { name: "Ford Transit", short: "Transit", seats: 10 },
  { name: "Hyundai County", short: "County", seats: 25 },
];

export const shortVehicle = (v: string) => FLEET.find((f) => f.name === v)?.short || v;
export const seatsOf = (v: string) => FLEET.find((f) => f.name === v)?.seats;
export const vehicleForGroup = (pax: number) => (pax <= 6 ? "Chevrolet Suburban" : pax <= 10 ? "Ford Transit" : "Hyundai County");

const pad = (n: number) => String(n).padStart(2, "0");

/** "7:30 PM" / "19:30" / "7.30pm" → "19:30"; "" if unreadable. */
export function to24h(t: string): string {
  const m = String(t).trim().match(/^(\d{1,2})[:.](\d{2})\s*([ap])?\.?\s*m?\.?$/i);
  if (!m) return "";
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
  return h < 24 && min < 60 ? `${pad(h)}:${pad(min)}` : "";
}

export const niceTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h)) return t;
  return `${h % 12 || 12}:${pad(m || 0)} ${h < 12 ? "AM" : "PM"}`;
};

export const niceDate = (d: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", opts);

export const minutes = (t: string) => {
  const m = String(t).match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export type ParsedBooking = Partial<{
  service: string; vehicle: string; date: string; time: string; pickup: string; dropoff: string; pax: string;
  airline: string; flight: string; activities: string; name: string; email: string; phone: string; notes: string;
}>;

/**
 * Reads a booking message in the website's "• Label: value" format
 * (as sent on WhatsApp or by email) and returns the fields it finds.
 */
export function parseBookingMessage(txt: string): ParsedBooking {
  const out: ParsedBooking = {};
  const map: Record<string, keyof ParsedBooking> = {
    service: "service", vehicle: "vehicle", date: "date", pickup: "pickup", "drop-off": "dropoff", dropoff: "dropoff",
    flight: "flight", airline: "airline", activities: "activities", passengers: "pax", pax: "pax", name: "name",
    "full name": "name", email: "email", phone: "phone", whatsapp: "phone", notes: "notes", time: "time",
  };
  String(txt).split(/\r?\n/).forEach((line) => {
    const m = line.replace(/^[\s•*\-]+/, "").match(/^([A-Za-z\- ]+):\s*(.+)$/);
    if (!m) return;
    const k = map[m[1].trim().toLowerCase()];
    if (!k) return;
    let v = m[2].trim();
    if (k === "date") {
      const d = v.match(/(\d{4}-\d{2}-\d{2})(?:\s*at\s*(\d{1,2}[:.]\d{2}\s*(?:[ap]\.?m\.?)?))?/i);
      if (d) {
        out.date = d[1];
        if (d[2]) out.time = to24h(d[2]);
      }
      return;
    }
    if (k === "time") { const t = to24h(v); if (t) out.time = t; return; }
    if (k === "pax") v = (v.match(/\d+/) || [""])[0];
    if (k === "service") v = ADMIN_SERVICES.find((s) => s.toLowerCase() === v.toLowerCase()) || v;
    if (k === "vehicle") v = FLEET.find((f) => v.toLowerCase().includes(f.short.toLowerCase()))?.name || v;
    if (k === "flight") {
      // The website sends "Flight: JetBlue B6 1234": split the airline from the flight number.
      const f = v.match(/^(.*?)\s*([A-Z0-9]{2}\s?\d{1,4}[A-Z]?)$/i);
      if (f && f[1]) { out.airline = f[1]; v = f[2].toUpperCase(); }
    }
    out[k] = v;
  });
  return out;
}

/** A partner's full name from first and last name. */
export const fullName = (p: { name: string; last_name: string }) => [p.name, p.last_name].map((x) => x.trim()).filter(Boolean).join(" ");


/**
 * The price from the rates on the website (one way / 3 hours), or null when the website has no price for it
 * (e.g. a private tour in the SUV or van, the Pariba Experience). New bookings get this price automatically.
 */
export const suggestPrice = (service: string, vehicle: string, pax: number): number | null => {
  const v = vehicle.toLowerCase();
  const suv = v.includes("suburban"), van = v.includes("transit"), bus = v.includes("county");
  switch (service) {
    case "Airport Transfer":
    case "Premium Transportation": // a point-to-point ride: the "Transfer" rate
      if (suv) return 70;
      if (van) return 69 + Math.max(0, pax - 6) * 10;
      return null;
    case "VIP Transfer":
      return suv ? 130 : null;
    case "Island Tour":
      return bus && pax > 0 ? 25 * pax : null;
    case "Private Tour":
    case "Private Night Tour":
      return bus ? 390 : null;
    case "Bar Hopping":
      return van || bus ? 275 : null;
    default:
      return null;
  }
};
