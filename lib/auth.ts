import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "advenza_admin";
const MAX_AGE = 60 * 60 * 24 * 14; // stay signed in for 14 days

const password = () => process.env.ADMIN_PASSWORD || "";
export const adminConfigured = () => password().length >= 8;

// Sessions are signed with a key derived from the password (or ADMIN_SESSION_SECRET),
// so changing the password signs everyone out.
const key = () => process.env.ADMIN_SESSION_SECRET || `advenza-admin:${password()}`;
const sign = (v: string) => createHmac("sha256", key()).update(v).digest("base64url");

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(input: string) {
  return adminConfigured() && same(sign(`pw:${input}`), sign(`pw:${password()}`));
}

export async function startSession() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}

export async function isSignedIn() {
  if (!adminConfigured()) return false;
  const v = (await cookies()).get(COOKIE)?.value || "";
  const [exp, sig] = v.split(".");
  if (!exp || !sig || !same(sig, sign(exp))) return false;
  return Number(exp) > Date.now() / 1000;
}

/**
 * The key the Google Apps Script (Gmail → Viator import, Google Calendar sync) sends.
 * Derived from the password, so changing the password means pasting the script again.
 */
export const syncToken = () => sign("apps-script-sync:v1").slice(0, 32);
export const checkSyncToken = (t: string) => adminConfigured() && same(t, syncToken());

/** The private ntfy.sh topic the owner's phone subscribes to for loud new-booking alerts. */
export const pushTopic = () => `advenza-${sign("ntfy-topic:v1").replace(/[^A-Za-z0-9]/g, "").slice(0, 20).toLowerCase()}`;

/** Signs a one-tap action (confirm / delete a booking) for the buttons on the phone alert. */
export const actionSig = (id: number, act: string) => sign(`quick:${id}:${act}`).slice(0, 24);
export const checkActionSig = (id: number, act: string, sig: string) => adminConfigured() && same(sig, actionSig(id, act));

// Private link for the drivers' trips page. "New link" in the admin bumps the version, so an old link stops working.
export const driversToken = (version: number) => sign(`drivers:v${version}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 22);
/** The drivers' private ntfy topic; it changes with the drivers' link, so a new link also cuts off old phones. */
export const driversTopic = (version: number) => `advenza-drv-${sign(`drivers-topic:v${version}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 18).toLowerCase()}`;
/** The guest's own payment page for one booking: /pay/<id>/<paySig>. */
export const paySig = (id: number) => sign(`pay:${id}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
export const checkPaySig = (id: number, s: string) => adminConfigured() && same(s, paySig(id));
export const payPath = (id: number) => `/pay/${id}/${paySig(id)}`;
export const checkDriversToken = (t: string, version: number) => adminConfigured() && same(t, driversToken(version));
