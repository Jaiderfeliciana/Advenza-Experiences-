import "server-only";
import { adminConfigured, pushTopic } from "./auth";
import { niceDate, niceTime } from "./booking-text";

// Loud phone alerts through ntfy (https://ntfy.sh, free): the owner installs the ntfy app and
// subscribes to the private topic shown on /admin/connect. NTFY_URL can point at another ntfy server.
const base = () => (process.env.NTFY_URL || "https://ntfy.sh").replace(/\/$/, "");

type PushBooking = { service: string; date: string; time: string; name: string; pax: number; pickup: string };

async function send(title: string, message: string, click?: string) {
  if (!adminConfigured()) return;
  const res = await fetch(base(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: pushTopic(), title, message, priority: 5, tags: ["rotating_light"], ...(click ? { click } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`ntfy answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

const SOURCE: Record<string, string> = { website: "website", whatsapp: "WhatsApp", viator: "Viator" };

export function pushNewBooking(id: number, b: PushBooking, source: string, adminUrl: string) {
  const when = `${niceDate(b.date, { weekday: "short", day: "numeric", month: "short" })} ${niceTime(b.time)}`;
  return send(
    `New booking #${id} (${SOURCE[source] || source})`,
    `${when} · ${b.service} · ${b.name || "No name"} (${b.pax} pax)${b.pickup ? `\nPickup: ${b.pickup}` : ""}`,
    `${adminUrl}?view=calendar&day=${b.date}&open=${id}`,
  );
}

export const pushTest = () => send("Advenza: test alert", "This is how new bookings will sound. 🔔");
