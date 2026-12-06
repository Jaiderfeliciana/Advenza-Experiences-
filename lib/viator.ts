// Reads the booking emails Viator sends (new booking, booking request, amendment, cancellation).
// Works on the plain-text body Gmail gives and on the HTML version.

import { FLEET, to24h, vehicleForGroup } from "./booking-text";

export type ViatorEmail = {
  kind: "booking" | "cancellation" | "amendment" | "other";
  ref: string; // BR-123456789
  tour: string;
  option: string; // the "tour grade", e.g. "Airport Transfer & Drop-off"
  service: string;
  vehicle: string;
  date: string; // YYYY-MM-DD ("" if not found)
  time: string; // HH:MM if Viator or the guest gave one, else ""
  timeFrom: "viator" | "guest note" | "";
  pax: number;
  name: string;
  travelers: string;
  phone: string;
  email: string;
  pickup: string;
  price: number | null;
  special: string;
  changes: string[]; // amendment lines, e.g. "Travel date changed from 31 Mar 2027 to 30 Mar 2027."
  newDate: string; // from an amendment that moves the date
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "Wed, Dec 02, 2026", "Dec 2, 2026", "30 Mar 2027", "2027-03-30" → "YYYY-MM-DD". */
export function viatorDate(s: string): string {
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  let m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  let mon: string, day: string, year: string;
  if (m) [, mon, day, year] = m;
  else {
    m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/);
    if (!m) return "";
    [, day, mon, year] = m;
  }
  const i = MONTHS.indexOf(mon.toLowerCase());
  return i < 0 ? "" : `${year}-${pad(i + 1)}-${pad(Number(day))}`;
}

function toLines(body: string): string[] {
  let t = String(body || "");
  if (/<(td|tr|div|p|br|table)\b/i.test(t)) {
    t = t
      .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, " · ")
      .replace(/<\/(td|th|tr|p|div|li|h\d|table)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  }
  return t
    .replace(/<br\s*\/?>/gi, " · ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // markdown links → their text
    .split(/\r?\n|\|/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function parseViatorEmail(subject: string, body: string): ViatorEmail {
  const lines = toLines(body);
  const get = (...labels: string[]) => {
    for (const label of labels) {
      const re = new RegExp(`^${label.replace(/[/()]/g, "\\$&")}\\s*:\\s*(.*)$`, "i");
      for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(re);
        if (!m) continue;
        // In the HTML version the value can be in the next cell.
        const v = m[1].trim() || (lines[i + 1] && !/:\s*$/.test(lines[i + 1]) ? lines[i + 1] : "");
        if (v) return v;
      }
    }
    return "";
  };
  const all = `${subject}\n${lines.join("\n")}`;

  const kind: ViatorEmail["kind"] =
    /cancel/i.test(subject) ? "cancellation"
      : /amend/i.test(subject) ? "amendment"
        : /new booking|booking request|request/i.test(subject) || /Booking (Confirmation|Request)/i.test(all) ? "booking"
          : "other";

  const ref = (all.match(/BR-\d{6,}/i) || [""])[0].toUpperCase();
  const tour = get("Tour Name") || (lines.find((l, i) => /^(Canceled|Cancelled|Amended)$/i.test(lines[i - 1] || "")) ?? "");

  const gradeRaw = get("Tour Grade", "Tour Option");
  const gradeTime = gradeRaw.match(/(\d{1,2}:\d{2})\s*$/)?.[1] || "";
  const option = gradeRaw.replace(/\s*\d{1,2}:\d{2}\s*$/, "").trim();
  const desc = get("Tour Grade Description");

  const travelers = get("Travelers");
  const pax = (travelers.match(/\d+/g) || []).reduce((t, n) => t + Number(n), 0);

  let pickup = get("Hotel Pickup", "Pickup Point/Meeting point", "Pickup Point", "Meeting Point", "Pickup Location");
  if (/not decided|has not|will reach out/i.test(pickup)) pickup = "";
  // "Aruba Cruise Terminal, Aruba Cruise Terminal, Lloyd G. Smith…" → drop the repeated part.
  const parts = pickup.split(/,\s*/);
  if (parts.length > 1 && parts[0] === parts[1]) pickup = parts.slice(1).join(", ");

  let special = get("Special Requirements");
  if (/^(no|none|n\/a|-|no\.?)$/i.test(special)) special = "";

  const phoneRaw = get("Phone");
  const phoneNum = phoneRaw.replace(/\(.*?\)/g, "").replace(/^[A-Z]{2}(?=\+)/, "").match(/\+?\d[\d\s().-]{5,}\d/);
  const phone = phoneNum ? phoneNum[0].replace(/\s+/g, " ").trim() : "";
  const email = (get("Email").match(/[^\s<>()[\]]+@[^\s<>()[\]]+\.[a-z]{2,}/i) || [""])[0];

  const priceM = get("Net Rate").replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);

  // Time: Viator gives one in the tour grade for timed departures ("08:00"); "00:00" means none.
  // Otherwise look for one in the guest's note ("We would like to book for 8 am").
  let time = gradeTime && gradeTime !== "00:00" ? to24h(gradeTime) : "";
  let timeFrom: ViatorEmail["timeFrom"] = time ? "viator" : "";
  if (!time && special) {
    const t = special.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?\s*m\b/i);
    if (t) { time = to24h(`${t[1]}:${t[2] || "00"} ${t[3]}m`); timeFrom = time ? "guest note" : ""; }
  }

  const text = `${option} ${desc} ${tour}`;
  const vehicle = FLEET.find((f) => new RegExp(f.short, "i").test(`${desc} ${option}`))?.name
    || (pax ? vehicleForGroup(pax) : "Chevrolet Suburban");
  const service = /airport/i.test(text) ? "Airport Transfer" : /night/i.test(text) ? "Private Night Tour"
    : /island tour/i.test(text) ? "Island Tour" : /tour/i.test(option) ? "Private Tour" : option || tour || "Viator booking";

  const changes = lines.filter((l) => /changed from .+ to /i.test(l)).map((l) => l.replace(/^[•\s]+/, ""));
  const moved = changes.map((c) => c.match(/date changed from .+? to (.+?)\.?$/i)).find(Boolean);

  return {
    kind, ref, tour, option, service, vehicle,
    date: viatorDate(get("Travel Date") || subject),
    time, timeFrom, pax, name: get("Lead Traveler Name", "Lead traveler name"), travelers: get("Traveler Names"),
    phone, email, pickup, price: priceM ? Number(priceM[1]) : null, special, changes,
    newDate: moved ? viatorDate(moved[1]) : "",
  };
}
