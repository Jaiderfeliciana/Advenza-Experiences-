import "server-only";
import { actionSig, adminConfigured, pushTopic } from "./auth";
import { niceDate, niceTime } from "./booking-text";

// Loud phone alerts through ntfy (https://ntfy.sh, free): the owner installs the ntfy app and
// subscribes to the private topic shown on /admin/connect. NTFY_URL can point at another ntfy server.
const base = () => (process.env.NTFY_URL || "https://ntfy.sh").replace(/\/$/, "");

type PushBooking = { service: string; date: string; time: string; name: string; pax: number; pickup: string; price?: number | null };

type Action = { action: "view" | "http"; label: string; url: string; method?: string; clear?: boolean };

async function send(title: string, message: string, click?: string, actions?: Action[]) {
  return sendTo(pushTopic(), title, message, { click, actions, priority: 5, tags: ["rotating_light"] });
}

/** Posts one alert to an ntfy topic (the owner's, or the drivers'). */
export async function sendTo(topic: string, title: string, message: string, o: { click?: string; actions?: Action[]; priority?: number; tags?: string[] } = {}) {
  if (!adminConfigured()) return;
  const res = await fetch(base(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, title, message, priority: o.priority ?? 4, tags: o.tags ?? [], ...(o.click ? { click: o.click } : {}), ...(o.actions ? { actions: o.actions } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`ntfy answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

const SOURCE: Record<string, string> = { website: "website", whatsapp: "WhatsApp", viator: "Viator", email: "email" };

export function pushNewBooking(id: number, b: PushBooking, source: string, adminUrl: string, again = false) {
  const when = `${niceDate(b.date, { weekday: "short", day: "numeric", month: "short" })} ${niceTime(b.time)}`;
  const open = `${adminUrl}?view=calendar&day=${b.date}&open=${id}`;
  const quick = (act: string) => `${new URL(adminUrl).origin}/api/quick?id=${id}&act=${act}&sig=${actionSig(id, act)}`;
  return send(
    `${again ? "⏰ Still waiting: " : ""}New booking #${id} (${SOURCE[source] || source})`,
    `${when} · ${b.service} · ${b.name || "No name"} (${b.pax} pax)${b.price != null ? ` · $${b.price}` : ""}${b.pickup ? `\nPickup: ${b.pickup}` : ""}`,
    open,
    [
      { action: "http", label: "✅ Confirm", url: quick("confirm"), method: "POST", clear: true },
      { action: "http", label: "🗑 Delete", url: quick("delete"), method: "POST", clear: true },
      { action: "view", label: "Open", url: open },
    ],
  );
}

/** A driver confirmed or deleted (cancelled) a trip on the drivers page. */
export function pushDriverAction(id: number, b: PushBooking, confirmed: boolean, adminUrl: string) {
  const when = `${niceDate(b.date, { weekday: "short", day: "numeric", month: "short" })} ${niceTime(b.time)}`;
  return send(
    confirmed ? `✅ Driver confirmed trip #${id}` : `🗑 Driver deleted trip #${id}`,
    `${when} · ${b.service} · ${b.name || "No name"} (${b.pax} pax)${confirmed ? "" : "\nIt is now cancelled. Open it in the admin panel to restore it."}`,
    `${adminUrl}?view=calendar&day=${b.date}&open=${id}`,
  );
}

export const pushPartner = (id: number, p: { name: string; last_name: string; company: string; phone: string; email: string }, adminUrl: string) =>
  send(`New partner request #${id}`, `${p.company} · ${p.name} ${p.last_name}\n${p.phone} · ${p.email}`, `${adminUrl}/partners`);

export const pushTest = () => send("Advenza: test alert", "This is how new bookings will sound. 🔔");
