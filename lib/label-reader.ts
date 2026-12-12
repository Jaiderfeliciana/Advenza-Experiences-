// Reads "Label: value" booking details the way hotels, agencies and booking tools write them in emails:
// many names for the same thing ("Guest name", "Client", "Lead traveler"), and values on the same line,
// after a tab, or on the next line (emails built from tables arrive like that once turned into text).

import { ADMIN_SERVICES, FLEET } from "./booking-text";
import { findDate, findPax, findTime } from "./chat-reader";

export type Labeled = Partial<{
  service: string; vehicle: string; date: string; time: string; pickup: string; dropoff: string; pax: number;
  airline: string; flight: string; name: string; email: string; phone: string; notes: string;
}>;

type Key = keyof Labeled | "children" | "first" | "last";

const ALIASES: [RegExp, Key][] = [
  [/^(pick ?up|pickup|service|arrival|start|transfer|tour) (time|hour)$|^time( of pick ?up)?$|^hora$/, "time"],
  [/^(pick ?up|pickup|service|arrival|travel|transfer|tour|booking|reservation) date$|^date( of (service|travel|arrival|pick ?up))?$|^fecha$|^datum$/, "date"],
  [/^date (and|&) time$|^when$|^date time$/, "date"],
  [/^first name$|^given name$/, "first"],
  [/^(last name|surname|family name)$/, "last"],
  [/^(full )?name$|^(guest|guests|client|customer|passenger|traveler|traveller|lead|main|primary|contact|reservation|booking|booker)( s)?( full)? name$|^(guest|client|customer|cliente|passenger|lead (traveler|traveller|passenger|guest)|main (guest|passenger|contact)|booked by|booker|nombre|naam)$/, "name"],
  [/^(pax|passengers?|guests|people|persons|personas|adults?|travel+ers|party size|group size|group|(total )?(number|no|nr|num|amount|qty) (of )?(passengers|pax|people|persons|guests|travel+ers|adults))$|^total (pax|passengers|guests|people)$/, "pax"],
  [/^(children|kids|child|infants?|ninos)$/, "children"],
  [/^(phone|phone number|mobile|mobile number|mobile phone|cell|cell phone|cellphone|tel|telephone|whatsapp|whats app|contact number|contact phone|telefono|celular)$/, "phone"],
  [/^(e ?mail|e ?mail address|email address|correo)$/, "email"],
  [/^(flight|flight number|flight no|flight nr|flight num|flight info|flight details|arrival flight|departure flight|flight arrival|vuelo)$/, "flight"],
  [/^(airline|carrier|aerolinea)$/, "airline"],
  [/^(pick ?up|pickup|pick ?up (location|address|place|point|hotel|from)|from|hotel|origin|pick ?up at|collect from|recoger)$/, "pickup"],
  [/^(drop ?off|dropoff|drop ?off (location|address|place|point|hotel)|to|destination|going to|deliver to|destino)$/, "dropoff"],
  [/^(service|service type|type of service|product|tour|tour name|transfer type|servicio)$/, "service"],
  [/^(vehicle|car|vehicle type|car type)$/, "vehicle"],
  [/^(notes?|special requests?|comments?|remarks?|additional info(rmation)?|message)$/, "notes"],
];

const keyOf = (label: string): Key | null => {
  const l = label.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  if (!l || l.length > 40) return null;
  return ALIASES.find(([re]) => re.test(l))?.[1] ?? null;
};

const clean = (l: string) => l.replace(/\*\*|__/g, "").replace(/^[\s•*\-#>|]+/, "").replace(/\s*\|\s*$/, "").trim();

/** Splits a line into label and value: "Name: John", "Name\tJohn", "Name   John", "| Name | John |". */
function split(line: string): [string, string] | null {
  const cells = line.split(/\s*\|\s*/).filter(Boolean);
  if (cells.length === 2 && keyOf(cells[0])) return [cells[0], cells[1]];
  let m = line.match(/^([^:：]{2,40}?)\s*[:：]\s*(.*)$/);
  if (m && keyOf(m[1])) return [m[1], m[2]];
  m = line.match(/^(.{2,40}?)(?:\t+|\s{3,})(.+)$/);
  if (m && keyOf(m[1])) return [m[1], m[2]];
  if (keyOf(line)) return [line, ""];
  return null;
}

const HEADER = /^(from|sent|date|subject|to|cc|bcc|reply-to|van|verzonden|aan|onderwerp|de|enviado|para|asunto)\s*:/i;

/**
 * Takes out the header block of a forwarded or quoted email ("From: … <x@y>", "Date: …", "Subject: …"):
 * its Date is when the email was sent, not the trip. The sender's name is kept as a last-resort guest name.
 */
function dropMailHeaders(lines: string[]): string[] {
  const out = [...lines];
  out.forEach((l, i) => {
    if (!/^(from|van|de)\s*:.*@/i.test(l)) return;
    let a = i, b = i;
    while (a > 0 && a > i - 6 && HEADER.test(out[a - 1])) a--;
    while (b < out.length - 1 && b < i + 6 && HEADER.test(out[b + 1])) b++;
    for (let j = a; j <= b; j++) if (j !== i) out[j] = "";
  });
  return out;
}

export function readLabels(text: string): Labeled {
  const out: Labeled = {};
  let first = "", last = "", fromName = "", kids = 0;
  const lines = dropMailHeaders(String(text).split(/\r?\n/).map(clean));
  for (let i = 0; i < lines.length; i++) {
    const s = split(lines[i]);
    if (!s) continue;
    let [label, value] = s;
    value = value.trim();
    if (!value) {
      // The value is on the next non-empty line (table emails), unless that line is itself a label.
      let j = i + 1;
      while (j < lines.length && !lines[j]) j++;
      if (j < lines.length && !split(lines[j]) && lines[j].length < 200) { value = lines[j]; i = j; }
    }
    if (!value) continue;
    const k = keyOf(label)!;
    // Forwarded-email headers: "From: Jane Doe <jane@x.com>" names the sender, it is not a pickup place.
    if ((k === "pickup" || k === "dropoff") && /@/.test(value)) {
      if (k === "pickup" && /^from$/i.test(label.trim())) fromName ||= value.replace(/<[^>]*>|\S+@\S+/g, "").replace(/["']/g, "").trim();
      continue;
    }
    switch (k) {
      case "first": first ||= value; break;
      case "last": last ||= value; break;
      case "children": kids += findPax(`${value} kids`) || Number((value.match(/\d+/) || ["0"])[0]); break;
      case "pax": if (!out.pax) out.pax = findPax(`${value} people`) || Number((value.match(/\d+/) || ["0"])[0]) || undefined; break;
      case "date": {
        if (!out.date) out.date = findDate(value) || undefined;
        if (!out.time) out.time = findTime(value) || undefined;
        break;
      }
      case "time": if (!out.time) out.time = findTime(value) || undefined; break;
      case "email": if (!out.email) out.email = (value.match(/[^\s<>()[\]@,;:]+@[^\s<>()[\]@,;:]+\.[a-z]{2,}/i) || [""])[0] || undefined; break;
      case "phone": if (!out.phone && /\d{5}/.test(value.replace(/\D/g, ""))) out.phone = value.replace(/[^\d+()\s.-]/g, "").trim(); break;
      case "service": if (!out.service) out.service = ADMIN_SERVICES.find((x) => value.toLowerCase().includes(x.toLowerCase())) || undefined; break;
      case "vehicle": if (!out.vehicle) out.vehicle = FLEET.find((f) => value.toLowerCase().includes(f.short.toLowerCase()))?.name; break;
      case "flight": {
        if (out.flight) break;
        const f = value.match(/^(.*?)\s*([A-Z0-9]{2}\s?-?\d{1,4}[A-Z]?)\b/i);
        if (f) { out.flight = f[2].toUpperCase().replace("-", " "); if (f[1] && !out.airline) out.airline = f[1].trim(); }
        else out.flight = value.slice(0, 20);
        break;
      }
      default: if (!out[k]) (out as Record<string, string>)[k] = value.slice(0, 300);
    }
  }
  if (!out.name && (first || last)) out.name = [first, last].filter(Boolean).join(" ");
  if (!out.name && fromName) out.name = fromName;
  if (kids && out.pax) out.pax += kids;
  else if (kids) out.pax = kids;
  return out;
}

/** The text without forwarded/quoted email header blocks (for the other readers). */
export const withoutMailHeaders = (text: string) => dropMailHeaders(String(text).split(/\r?\n/)).join("\n");
