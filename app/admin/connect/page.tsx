import { headers } from "next/headers";
import { appsScript, SCRIPT_VERSION } from "@/lib/apps-script";
import { pushTopic, syncToken } from "@/lib/auth";
import { sendTestAlert } from "../actions";
import { getSettings } from "@/lib/db";
import { CopyBox, TestAlertButton } from "../ClientBits";
import { requireAdmin, Shell } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect Viator, Google Calendar and phone alerts" };

const ago = (d?: Date) => {
  if (!d) return "never";
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export default async function ConnectPage() {
  await requireAdmin();
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const site = `${proto}://${host}`;
  const s = await getSettings().catch(() => ({}) as Awaited<ReturnType<typeof getSettings>>);
  const cal = s.calendar;
  const via = s.viator;
  let lastViator = "";
  try {
    if (via) { const v = JSON.parse(via.v); lastViator = `${v.ref || ""} ${v.result}`.trim(); }
  } catch { /* ignore */ }
  const topic = pushTopic();
  const live = cal && Date.now() - new Date(cal.at).getTime() < 20 * 60000;
  const old = live && s.script?.v !== SCRIPT_VERSION;

  return (
    <Shell signedIn>
      <h1 className="adm-h1">Connect Viator and Google Calendar</h1>

      <section className="adm-card adm-connect">
        <p className={live ? "adm-ok" : "adm-note"}>
          {live
            ? `Connected. Last check ${ago(cal.at)}: ${cal.v} bookings in Google Calendar.`
            : cal ? `The Google script last checked in ${ago(cal.at)}. It should check every 5 minutes: open it on script.google.com and run "setup" again.`
              : "Not connected yet. Follow the steps below once."}
          {lastViator && ` Last Viator email: ${lastViator} (${ago(via?.at)}).`}
        </p>

        {old && (
          <p className="adm-note">
            <b>Update the script:</b> a new version sends a phone pop-up for every new booking and 30 minutes before every ride. Copy the script below, open your
            project on <a href="https://script.google.com/home" target="_blank" rel="noopener">script.google.com</a>, select all,
            paste it over the old one, save, then run <b>setup</b> again (allow the new permission if Google asks).
          </p>
        )}

        <p>
          A small Google script runs in the business Google account, for free. Every 5 minutes it:
        </p>
        <ul>
          <li>adds new <b>Viator bookings</b> from Gmail to this panel, updates <b>amended</b> ones and marks <b>cancelled</b> ones;</li>
          <li>copies every booking into a Google Calendar called <b>Advenza Bookings</b>, with all the details, and keeps it up to date;</li>
          <li>sends a <b>phone notification</b> for every new booking a guest makes (website, WhatsApp button or Viator), through the Google Calendar app;</li>
          <li>pops up a <b>reminder 30 minutes before every ride</b>, even when the admin panel is closed.</li>
        </ul>

        <h2>Set it up (about 3 minutes, once)</h2>
        <ol>
          <li>On a computer, sign in to Google as <b>advenzaexperiences@gmail.com</b> and open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">script.google.com → New project</a>.</li>
          <li>Delete the text that is there, then paste the script below. Click the <b>Save</b> icon.</li>
          <li>At the top, choose <b>setup</b> in the function list and click <b>Run</b>.</li>
          <li>Google asks for permission: <b>Review permissions</b> → choose the account → <b>Advanced</b> → <b>Go to Untitled project (unsafe)</b> → <b>Allow</b>. Google says &ldquo;unsafe&rdquo; only because you wrote the script yourself instead of buying it from a store.</li>
          <li>Done. Come back to this page: after a minute it says <b>Connected</b>. The Google Calendar app on your phone shows the <b>Advenza Bookings</b> calendar
            (if not: tap ☰ and tick it). Make sure the Calendar app is allowed to send notifications.</li>
        </ol>

        <CopyBox text={appsScript(site, syncToken())} label="Copy the script" />

        <h2 id="alerts">Loud alert on your phone for every new booking</h2>
        <p>
          The moment a guest books (website, WhatsApp button or Viator), the free <b>ntfy</b> app on your phone rings with an
          urgent alert. Tap it to open the booking. This works by itself; it doesn&apos;t need the Google script.
        </p>
        <ol>
          <li>Install <b>ntfy</b> on your phone: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone (App Store)</a> or{" "}
            <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android (Google Play)</a>. Allow notifications when it asks.</li>
          <li>In the app, tap <b>+</b> and type this topic name exactly (keep it private, it&apos;s like a password): <code>{topic}</code>. Leave the server as ntfy.sh and tap <b>Subscribe</b>.</li>
          <li>Press <b>Send a test alert</b> below. Your phone should ring.</li>
          <li><b>Make it louder:</b> on Android, in ntfy open <b>Settings</b> and turn on <b>Keep alerting for highest priority</b>: it keeps ringing until you open it.
            On iPhone, allow <b>Time Sensitive</b> notifications for ntfy (Settings → Notifications → ntfy) so alerts come through Focus / Do Not Disturb,
            and keep the ring/silent switch on ring.</li>
        </ol>
        <TestAlertButton action={sendTestAlert} />

        <p className="adm-small">
          Viator bookings arrive as <b>New</b> so you can check them: Viator usually doesn&apos;t give a pickup time, so it is set to 9:00 AM
          (or the time the guest wrote) until you change it. The script contains a private key: don&apos;t share it. If you change the admin
          password, copy the script again and paste it over the old one. Bookings from Renato still come in through the{" "}
          <b>Email imports</b> planner.
        </p>
      </section>
    </Shell>
  );
}
