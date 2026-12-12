import "server-only";
import { CONTACT } from "@/lib/site";
import type { NewBooking } from "@/lib/db";

// Emails the owner about each new booking, through Resend (https://resend.com).
//   RESEND_API_KEY  required; without it no email is sent
//   NOTIFY_EMAIL    who gets the emails (comma-separated); defaults to the business email
//   NOTIFY_FROM     sender; defaults to Resend's test sender, which can only email the
//                   address the Resend account was created with. Verify your domain in
//                   Resend to send from e.g. "Advenza Bookings <bookings@yourdomain.com>".
const API = process.env.RESEND_API_URL || "https://api.resend.com/emails";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const niceDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const niceTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export const notifyConfigured = () => Boolean(process.env.RESEND_API_KEY);

export async function notifyOwner(id: number, b: NewBooking, adminUrl: string, source = "website", price: number | null = null) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const to = (process.env.NOTIFY_EMAIL || CONTACT.email).split(",").map((s) => s.trim()).filter(Boolean);
  const from = process.env.NOTIFY_FROM || "Advenza Bookings <onboarding@resend.dev>";
  const when = `${niceDate(b.date)} at ${niceTime(b.time)}`;

  const rows: [string, string][] = [
    ["When", when],
    ["Service", b.service],
    ["Vehicle", b.vehicle],
    ["Passengers", String(b.pax)],
    ["Price", price != null ? `$${price.toLocaleString("en-US", { maximumFractionDigits: 2 })} (website rate)` : "No set price: agree it with the customer"],
    ["Pickup", b.pickup],
    ["Drop-off", b.dropoff],
    ["Flight", [b.airline, b.flight].filter(Boolean).join(" ")],
    ["Activities", b.activities],
    ["Customer", b.name],
    ["Phone", b.phone],
    ["Email", b.email],
    ["Notes", b.notes],
    ["Reference", `#${id}`],
  ].filter(([, v]) => v) as [string, string][];

  const wa = b.phone.replace(/\D/g, "");
  const text = [
    `New booking request #${id}`,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    `Open the admin panel: ${adminUrl}`,
    wa.length >= 7 ? `WhatsApp the customer: https://wa.me/${wa}` : "",
    "Reply to this email to write to the customer.",
  ].filter((l, i, a) => l || a[i - 1]).join("\n");

  const btn = (href: string, label: string, red = false) =>
    `<a href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 18px;font:700 13px Arial,sans-serif;text-decoration:none;` +
    `color:#fff;background:${red ? "#E3262B" : "#222"};border-radius:2px">${esc(label)}</a>`;
  const html =
    `<div style="max-width:560px;margin:0 auto;font-family:Arial,sans-serif;color:#111">` +
    `<div style="background:#000;color:#fff;padding:18px 22px;font:800 14px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase">` +
    `Advenza · new booking <span style="color:#E3262B">#${id}</span></div>` +
    `<div style="padding:20px 22px;border:1px solid #e5e5e5;border-top:0">` +
    `<p style="margin:0 0 4px;font-size:20px;font-weight:800">${esc(b.service)}</p>` +
    `<p style="margin:0 0 18px;font-size:15px;color:#444">${esc(when)} · ${esc(b.name)}</p>` +
    `<table style="border-collapse:collapse;width:100%;font-size:14px">` +
    rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#777;vertical-align:top;white-space:nowrap">${esc(k)}</td>` +
      `<td style="padding:6px 0;font-weight:600;white-space:pre-wrap">${esc(v)}</td></tr>`).join("") +
    `</table><div style="margin-top:20px">` +
    btn(adminUrl, "Open admin panel", true) +
    (wa.length >= 7 ? btn(`https://wa.me/${wa}`, "WhatsApp customer") : "") +
    `</div><p style="margin:14px 0 0;font-size:12px;color:#888">Reply to this email to write to the customer.</p></div></div>`;

  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      reply_to: b.email,
      subject: `New booking #${id}${source === "whatsapp" ? " (sent on WhatsApp)" : ""}: ${b.service} · ${niceDate(b.date)} ${niceTime(b.time)} · ${b.name}`,
      text,
      html,
    }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
