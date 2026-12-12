import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaJSONSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import { ADMIN_SERVICES, FLEET, parseBookingMessage, to24h, vehicleForGroup } from "./booking-text";
import { readChat } from "./chat-reader";
import { readLabels, withoutMailHeaders } from "./label-reader";

/** True when ANTHROPIC_API_KEY is set in Vercel: then a pasted chat is read by Claude. */
export const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY);

export type ExtractedBooking = {
  service: string; vehicle: string; date: string; time: string; pickup: string; dropoff: string; pax: number;
  airline: string; flight: string; activities: string; name: string; email: string; phone: string; notes: string;
  /** What the message did not say and the owner should check (e.g. "pickup time"). */
  missing: string[];
  by: "ai" | "pattern";
};

const str = { type: "string" } as const;
const SCHEMA = {
  type: "object",
  properties: {
    is_booking: { type: "boolean", description: "False if the text is not a request for a ride or tour." },
    service: { type: "string", enum: [...ADMIN_SERVICES, "Other"] },
    vehicle: { type: "string", enum: [...FLEET.map((f) => f.name), ""], description: "Only if the guest asked for one." },
    date: { type: "string", description: "YYYY-MM-DD, or empty if not given." },
    time: { type: "string", description: "Pickup time as 24h HH:MM, or empty if not given." },
    pickup: str, dropoff: str,
    pax: { type: "integer", description: "Number of passengers, 0 if not given." },
    airline: str, flight: { type: "string", description: "Flight number, e.g. B6 1234." },
    activities: { type: "string", description: "Stops or activities asked for on a tour." },
    name: str, email: str, phone: { type: "string", description: "With country code if given." },
    notes: { type: "string", description: "Anything else useful for the driver: luggage, child seats, requests, price agreed." },
    missing: { type: "array", items: str, description: "Details needed for the ride that the message does not give." },
  },
  required: ["is_booking", "service", "vehicle", "date", "time", "pickup", "dropoff", "pax", "airline", "flight",
    "activities", "name", "email", "phone", "notes", "missing"],
  additionalProperties: false,
} as const;

const SYSTEM = `You read WhatsApp chats and messages that guests send to Advenza Experience, a private transport and tour company in Aruba, and pull out one booking.
Services: ${ADMIN_SERVICES.join(", ")}. A ride to or from the airport (AUA, Queen Beatrix) is an Airport Transfer.
Vehicles: ${FLEET.map((f) => `${f.name} (up to ${f.seats})`).join(", ")}.
The chat can be in English, Spanish, Papiamento or Dutch, and can include the owner's replies: use what was finally agreed.
Write the fields in English, keep names, hotels and addresses as written. Never invent a detail: leave it empty and list it in "missing".
For an arrival, the pickup is the airport and the drop-off is the hotel; give the flight's landing time as the time if that is all there is.`;

/** Today in Aruba as "Friday 2026-12-04", so "tomorrow" or "next Saturday" can be worked out. */
const today = () => {
  const d = new Date();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(d);
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: "America/Aruba", weekday: "long" }).format(d);
  return `${wd} ${day}`;
};

/** Reads a pasted WhatsApp chat or message into booking fields. Uses Claude when the key is set, else the website-format reader. */
export async function extractBooking(text: string): Promise<ExtractedBooking | null> {
  if (aiConfigured) {
    try {
      return await withClaude(text);
    } catch (e) {
      console.error("AI booking reader failed, using the pattern reader", e);
    }
  }
  return withPattern(text);
}

async function withClaude(text: string): Promise<ExtractedBooking | null> {
  const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  const res = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaJSONSchemaOutputFormat(SCHEMA) },
    system: SYSTEM,
    messages: [{ role: "user", content: `Today in Aruba is ${today()}.\n\n<message>\n${text.slice(0, 20000)}\n</message>` }],
  });
  if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error(`No booking returned (${res.stop_reason})`);
  const o = res.parsed_output;
  if (!o.is_booking) return null;
  const pax = Math.max(0, Math.round(o.pax || 0));
  return {
    service: o.service === "Other" ? "Private Tour" : o.service,
    vehicle: o.vehicle || vehicleForGroup(pax || 1),
    date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : "",
    time: to24h(o.time) || "",
    pickup: o.pickup, dropoff: o.dropoff, pax, airline: o.airline, flight: o.flight, activities: o.activities,
    name: o.name, email: o.email, phone: o.phone, notes: o.notes, missing: o.missing, by: "ai",
  };
}

/** No AI: the website's "• Label: value" format, then labels as emails write them, then the chat reader's rules. */
function withPattern(text: string): ExtractedBooking | null {
  const p = parseBookingMessage(text);
  const l = readLabels(text);
  const c = readChat(withoutMailHeaders(text));
  const pick = (k: keyof typeof p) => (p[k] || "").trim() || String(l[k as keyof typeof l] ?? "").trim();
  const pax = Number(pick("pax")) || c.pax;
  const b = {
    service: pick("service") || c.service, vehicle: pick("vehicle") || (pick("pax") ? vehicleForGroup(pax) : c.vehicle),
    date: pick("date") || c.date, time: pick("time") || c.time, pickup: pick("pickup") || c.pickup, dropoff: pick("dropoff") || c.dropoff,
    pax, airline: pick("airline") || c.airline, flight: pick("flight") || c.flight, activities: pick("activities") || c.activities,
    name: pick("name") || c.name, email: pick("email") || c.email, phone: pick("phone") || c.phone, notes: pick("notes"),
  };
  const found = [b.date, b.time, b.pickup, b.dropoff, b.pax, b.flight, b.name, b.email, b.phone].filter(Boolean).length;
  if (!found) return null;
  const missing = [!b.date && "date", !b.time && "pickup time", !b.pax && "number of passengers", !b.pickup && "pickup place",
    !b.dropoff && b.service.includes("Transfer") && "drop-off place", !b.name && "guest's name", !b.phone && "phone"].filter(Boolean) as string[];
  return { ...b, missing, by: "pattern" };
}
