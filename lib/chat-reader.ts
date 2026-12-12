// Reads a booking out of a normal WhatsApp chat ("We land Dec 24 at 3:15pm on JetBlue, 4 people to the Hilton").
// No AI and no key needed: plain rules for the ways guests usually write. English, Spanish, Dutch and Papiamento words.

import { ADMIN_SERVICES, FLEET, vehicleForGroup } from "./booking-text";
import { AIRLINES, PLACES } from "./site";

export type ChatBooking = {
  service: string; vehicle: string; date: string; time: string; pickup: string; dropoff: string; pax: number;
  airline: string; flight: string; activities: string; name: string; email: string; phone: string; notes: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, enero: 1, januari: 1, feb: 2, february: 2, febrero: 2, februari: 2, mar: 3, march: 3, marzo: 3, maart: 3,
  apr: 4, april: 4, abril: 4, may: 5, mayo: 5, mei: 5, jun: 6, june: 6, junio: 6, juni: 6, jul: 7, july: 7, julio: 7, juli: 7,
  aug: 8, august: 8, agosto: 8, augustus: 8, sep: 9, sept: 9, september: 9, septiembre: 9, setiembre: 9,
  oct: 10, october: 10, octubre: 10, okt: 10, oktober: 10, nov: 11, november: 11, noviembre: 11,
  dec: 12, december: 12, diciembre: 12, dic: 12,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

const WEEKDAYS: [RegExp, number][] = [
  [/\b(sunday|sun|domingo|zondag|diadomingo)\b/i, 0], [/\b(monday|mon|lunes|maandag|dialuna)\b/i, 1],
  [/\b(tuesday|tue|tues|martes|dinsdag|diamars)\b/i, 2], [/\b(wednesday|wed|mi[eé]rcoles|woensdag|diarason)\b/i, 3],
  [/\b(thursday|thu|thurs|jueves|donderdag|diahuebs)\b/i, 4], [/\b(friday|fri|viernes|vrijdag|diabierna)\b/i, 5],
  [/\b(saturday|sat|s[aá]bado|zaterdag|diasabra)\b/i, 6],
];

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  een: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10,
  couple: 2, pair: 2,
};
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBER_WORDS[s.toLowerCase()] || 0);
const NUM = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})`;

// Airline codes that fly to Aruba → airline name.
const CODES: Record<string, string> = {
  AA: "American Airlines", B6: "JetBlue", DL: "Delta Air Lines", UA: "United Airlines", WN: "Southwest Airlines",
  SY: "Sun Country Airlines", AC: "Air Canada", WS: "WestJet", TS: "Air Transat", PD: "Porter Airlines",
  KL: "KLM Royal Dutch Airlines", OR: "TUI", CM: "Copa Airlines", LA: "LATAM Airlines", AV: "Avianca", P5: "Wingo",
  DM: "Arajet", "3R": "Divi Divi Air", PM: "Winair", PY: "Surinam Airways", NK: "Spirit Airlines", F9: "Frontier Airlines",
};
const AIRLINE_WORDS: [RegExp, string][] = [
  [/\bjet\s?blue\b/i, "JetBlue"], [/\bamerican\b/i, "American Airlines"], [/\bdelta\b/i, "Delta Air Lines"],
  [/\bunited\b/i, "United Airlines"], [/\bsouthwest\b/i, "Southwest Airlines"], [/\bsun\s?country\b/i, "Sun Country Airlines"],
  [/\bair\s?canada\b/i, "Air Canada"], [/\bwest\s?jet\b/i, "WestJet"], [/\btransat\b/i, "Air Transat"], [/\bporter\b/i, "Porter Airlines"],
  [/\bklm\b/i, "KLM Royal Dutch Airlines"], [/\btui\b/i, "TUI"], [/\bcopa\b/i, "Copa Airlines"], [/\blatam\b/i, "LATAM Airlines"],
  [/\bavianca\b/i, "Avianca"], [/\bwingo\b/i, "Wingo"], [/\barajet\b/i, "Arajet"], [/\bdivi\s?divi\b/i, "Divi Divi Air"],
  [/\bez\s?air\b/i, "EZAir"], [/\bwinair\b/i, "Winair"], [/\bsurinam\b/i, "Surinam Airways"], [/\bspirit\b/i, "Spirit Airlines"],
  [/\bfrontier\b/i, "Frontier Airlines"],
];

const AIRPORT = "Queen Beatrix International Airport (AUA)";
const CRUISE = "Aruba Cruise Terminal – Oranjestad";
const STOP = new Set(["aruba", "resort", "beach", "the", "&", "and", "casino", "spa", "by", "hotel", "all", "inclusive", "club", "–", "-", "s", "condos", "condominiums", "residences"]);

/** Today in Aruba as a date at noon UTC (so adding days never slips a day). */
function arubaToday(): Date {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date());
  return new Date(`${d}T12:00:00Z`);
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** WhatsApp copy/export lines start with "[12/5/26, 3:15 PM] Maria:" or "12/5/26, 3:15 PM - Maria:". Strip those. */
function splitChat(text: string): { body: string; senders: string[] } {
  const senders: string[] = [];
  const head = /^\s*\[?(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s*\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?|\d{1,2}[:.]\d{2}\s*(?:[ap]\.?\s?m\.?)?,?\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\]?\s*(?:-\s*)?([^:\n]{1,40}):\s*/i;
  const lines = text.split(/\r?\n/).map((l) => {
    const m = l.match(head);
    if (!m) return l;
    senders.push(m[1].trim());
    return l.slice(m[0].length);
  });
  return { body: lines.join("\n"), senders };
}

export function findDate(t: string): string {
  const today = arubaToday();
  const future = (y: number | null, m: number, d: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return "";
    let year = y ?? today.getUTCFullYear();
    if (year < 100) year += 2000;
    let s = `${year}-${pad(m)}-${pad(d)}`;
    if (y == null && s < iso(new Date(today.getTime() - 2 * 86400000))) s = `${year + 1}-${pad(m)}-${pad(d)}`;
    return s;
  };
  let m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return future(Number(m[1]), Number(m[2]), Number(m[3]));
  // "Dec 24", "December 24th, 2026", "diciembre 24"
  m = t.match(new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d{2}))?`, "i"));
  if (m) return future(m[3] ? Number(m[3]) : null, MONTHS[m[1].toLowerCase()], Number(m[2]));
  // "24 Dec", "24th of December", "24 de diciembre", "24 december 2026"
  m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+|de\\s+)?(${MONTH_RE})\\b\\.?(?:,?\\s+(?:de\\s+)?(20\\d{2}))?`, "i"));
  if (m) return future(m[3] ? Number(m[3]) : null, MONTHS[m[2].toLowerCase()], Number(m[1]));
  // "12/24", "24/12/2026": day first when the first number can't be a month, else month first (most guests are from the US).
  m = t.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b(?!\s*(?:pax|people|persons|personas))/);
  if (m && !/\d[:.]\d{2}/.test(m[0])) {
    const a = Number(m[1]), b = Number(m[2]);
    const [mon, day] = a > 12 ? [b, a] : [a, b];
    const s = future(m[3] ? Number(m[3]) : null, mon, day);
    if (s) return s;
  }
  if (/\b(today|tonight|hoy|vandaag|awe)\b/i.test(t)) return iso(today);
  if (/\b(day after tomorrow|pasado mañana|overmorgen)\b/i.test(t)) return iso(new Date(today.getTime() + 2 * 86400000));
  if (/\b(tomorrow|tmrw|ma[nñ]ana|morgen|mañan|mayan)\b/i.test(t)) return iso(new Date(today.getTime() + 86400000));
  for (const [re, wd] of WEEKDAYS) {
    if (!re.test(t)) continue;
    let add = (wd - today.getUTCDay() + 7) % 7;
    if (add === 0) add = 7;
    return iso(new Date(today.getTime() + add * 86400000));
  }
  return "";
}

export function findTime(t: string): string {
  const to = (h: number, min: number, ap?: string) => {
    if (ap) h = (h % 12) + (/p/i.test(ap) ? 12 : 0);
    return h < 24 && min < 60 ? `${pad(h)}:${pad(min)}` : "";
  };
  // "3:15pm", "3.15 p.m.", "3pm", "8 am"
  let m = t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?\s?m\b\.?/i);
  if (m) return to(Number(m[1]), Number(m[2] || 0), m[3]);
  // "15:15", "at 9:30", "a las 14:00", "om 10.00"
  m = t.match(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b(?!\s*(?:pax|people|persons))/);
  if (m) return to(Number(m[1]), Number(m[2]));
  // "at 8 in the morning/evening", "a las 8 de la noche"
  m = t.match(/\b(?:at|a las|om|na)\s+(\d{1,2})\b(?:\s*(?:o'?clock|uur|in the|de la|'s)?\s*(morning|ma[nñ]ana|ochtend|afternoon|tarde|middag|evening|night|noche|avond))?/i);
  if (m) {
    const h = Number(m[1]);
    const pm = m[2] && /afternoon|tarde|middag|evening|night|noche|avond/i.test(m[2]);
    if (h >= 1 && h <= 23) return to(pm && h < 12 ? h + 12 : h, 0);
  }
  if (/\b(noon|mediod[ií]a)\b/i.test(t)) return "12:00";
  return "";
}

export function findPax(t: string): number {
  const groups = `(?:people|persons?|pax|adults?|guests?|passengers?|travel+ers?|of us|personas?|pasajeros?|adultos?|personen|volwassenen|hende)`;
  let total = 0;
  const main = t.match(new RegExp(`\\b${NUM}\\s+${groups}\\b`, "i"))
    || t.match(new RegExp(`\\b(?:we are|we're|party of|group of|somos|for|para|voor|nos ta)\\s+${NUM}\\b(?!\\s*(?:[:.]\\d|am|pm|a\\.m|p\\.m|o'?clock|hours?|days?|nights?|horas?|dias?))`, "i"));
  if (main) total += num(main[1]);
  const kids = t.match(new RegExp(`\\b${NUM}\\s+(?:kids?|children|child|ni[nñ]os?|kinderen|baby|babies|infants?|mucha)\\b`, "i"));
  if (kids && main && !/\btotal\b/i.test(t)) total += num(kids[1]);
  else if (kids && !main) total += num(kids[1]);
  if (!total && /\b(my (wife|husband|partner|girlfriend|boyfriend) and i|a couple|me and my)\b/i.test(t)) total = 2;
  return total > 0 && total < 100 ? total : 0;
}

function findPlace(t: string): string {
  const lower = t.toLowerCase().replace(/[’']/g, "'");
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let best = "";
  let bestScore = 0;
  for (const p of PLACES) {
    if (p === AIRPORT || p === CRUISE) continue;
    const name = p.split(" – ")[0].toLowerCase().replace(/[’']/g, "'");
    const words = name.split(/[\s,()]+/).map((w) => w.replace(/'s$/, "")).filter((w) => w && !STOP.has(w));
    if (!words.length || !new RegExp(`\\b${esc(words[0])}`, "i").test(lower)) continue;
    if (lower.includes(`${words[0]} beach`) && !name.includes(`${words[0]} beach`)) continue; // "Eagle Beach" is the area, not Eagle Aruba Resort
    const hits = words.filter((w) => new RegExp(`\\b${esc(w)}`, "i").test(lower)).length;
    // Other places starting the same way need a second word to tell them apart.
    const shared = PLACES.some((o) => o !== p && o.toLowerCase().split(" – ")[0].includes(words[0]));
    if (shared && words.length > 1 && hits < 2) continue;
    const score = hits * 10 - (words.length - hits);
    if (score > bestScore) { best = p; bestScore = score; }
  }
  if (best) return best;
  if (/\bhilton\b/i.test(t) && !/embassy/i.test(t)) return "Hilton Aruba Caribbean Resort & Casino – Palm Beach";
  if (/\bhyatt\b/i.test(t) && !/place/i.test(t)) return "Hyatt Regency Aruba Resort, Spa & Casino – Palm Beach";
  if (/\bmarriott\b/i.test(t)) return "Aruba Marriott Resort & Stellaris Casino – Palm Beach";
  if (/\bri[uú]\b/i.test(t)) return "Riu Palace Aruba – Palm Beach";
  const m = t.match(/\b(?:staying at|stay at|hotel|resort|to the|at the|from the|pick (?:us )?up at|to|al|naar)\s+((?:[A-Z][\w'&.-]*\s?){1,4})/);
  return m && !/^(Airport|Aruba Airport|Dec|Jan|The|AUA|Queen)\b/.test(m[1]) ? m[1].trim() : "";
}

function findName(t: string, senders: string[]): string {
  const intro = /\b(?:my name is|name is|name:|guest:|guest name:|client:|customer:|nombre:|naam:|this is|me llamo|mi nombre es|soy|ik ben|mijn naam is|mi nomber ta)\s+/i.exec(t);
  const m = intro && t.slice(intro.index + intro[0].length).match(/^([A-ZÀ-Ý][\p{L}'-]+(?:\s+[A-ZÀ-Ý][\p{L}'-]+){0,2})/u);
  if (m) return m[1].trim();
  const guest = senders.find((s) => !/advenza|^you$|^tú$|^jij$/i.test(s) && !/^\+?[\d\s()-]+$/.test(s));
  if (guest) return guest;
  // A sign-off: the last line, or the end of the last sentence, is just 1–3 capitalized words.
  const lines = t.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] || "";
  const tail = last.match(/(?:^|[.!?]\s+|[-–—]\s*)([A-ZÀ-Ý][\p{L}'-]+(?:\s+[A-ZÀ-Ý][\p{L}'-]+){0,2})\s*[.!]?\s*$/u);
  if (tail && !/^(Thanks?|Thank you|Gracias|Bedankt|Danki|Regards|Hello|Hi|Ok|Okay|Please|Aruba|Dec|Jan)\b/i.test(tail[1])) return tail[1];
  return "";
}

/** Reads one booking out of a free-text chat. Fields it can't find stay empty. */
export function readChat(raw: string): ChatBooking {
  const { body, senders } = splitChat(String(raw || ""));
  const t = body.replace(/[‎‏‪-‮]/g, "");

  const email = (t.match(/[^\s<>()[\]@,;:]+@[^\s<>()[\]@,;:]+\.[a-z]{2,}/i) || [""])[0];
  const phone = ((t.match(/(?:\+|\b00)\d[\d\s().-]{7,}\d/) || t.match(/\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/) || [""])[0]).replace(/\s+/g, " ").trim();

  let airline = "";
  let flight = "";
  const fm = t.match(/\b([A-Z0-9]{2})\s?-?(\d{2,4})\b/g)?.map((f) => f.match(/^([A-Z0-9]{2})\s?-?(\d{2,4})$/)!).find((f) => CODES[f[1]]);
  if (fm) { flight = `${fm[1]} ${fm[2]}`; airline = CODES[fm[1]]; }
  if (!airline) airline = AIRLINE_WORDS.find(([re]) => re.test(t))?.[1] || "";
  if (!flight) { const f = t.match(/\bflight\s*(?:#|no\.?|number)?\s*([A-Z0-9]{2}\s?\d{2,4})\b/i); if (f) flight = f[1].toUpperCase(); }
  if (!airline && !flight && AIRLINES.some((a) => t.includes(a))) airline = AIRLINES.find((a) => t.includes(a))!;

  const airport = /\b(airport|aeropuerto|luchthaven|aeropuerto|aua|vliegveld)\b/i.test(t) || Boolean(flight);
  const cruise = /\b(cruise|crucero|ship|cruiseschip|port|terminal)\b/i.test(t);
  const leaving = /\b(to the airport|al aeropuerto|naar het vliegveld|naar de luchthaven|departure|departing|depart|leaving|flight (?:leaves|is at|departs)|going home|check ?out|salida|sali[mr]os|vertrek)\b/i.test(t);
  const place = findPlace(t);

  const s = t.toLowerCase();
  const service =
    /bar ?hop/.test(s) ? "Bar Hopping"
      : /pariba/.test(s) ? "Pariba Experience"
        : /night tour|tour (?:at|by) night|tour nocturno/.test(s) ? "Private Night Tour"
          : /island tour|tour (?:of|around) the island|tour por la isla|eilandtour|rond(?:rit|leiding)/.test(s) ? "Island Tour"
            : /\b(tour|excursion|sightseeing|paseo)\b/.test(s) ? "Private Tour"
              : /\bvip\b/.test(s) ? "VIP Transfer"
                : airport ? "Airport Transfer"
                  : cruise ? "Premium Transportation" : "Premium Transportation";

  let pickup = "";
  let dropoff = "";
  if (service === "Airport Transfer" || airport) {
    if (leaving) { pickup = place; dropoff = AIRPORT; } else { pickup = AIRPORT; dropoff = place; }
  } else if (cruise) {
    pickup = CRUISE; dropoff = place;
  } else {
    pickup = place;
  }

  const pax = findPax(t);
  const asked = FLEET.find((f) => new RegExp(`\\b${f.short}\\b`, "i").test(t))?.name
    || (/\b(bus|coach|autobus)\b/i.test(t) ? "Hyundai County" : /\b(van|bus ?ito|busje)\b/i.test(t) ? "Ford Transit" : "");
  const activities = service.includes("Tour") || service === "Bar Hopping" || service === "Pariba Experience"
    ? (t.match(/\b(?:visit|see|stops?|go to|ir a|visitar)\b[^.\n]{3,200}/i)?.[0] || "") : "";

  return {
    service: ADMIN_SERVICES.includes(service) ? service : "Premium Transportation",
    vehicle: asked || vehicleForGroup(pax || 1),
    date: findDate(t),
    time: findTime(t.replace(/\b[A-Z0-9]{2}\s?\d{2,4}\b/g, " ")),
    pickup, dropoff, pax, airline, flight, activities,
    name: findName(t, senders), email, phone, notes: "",
  };
}
