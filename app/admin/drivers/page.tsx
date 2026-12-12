import { headers } from "next/headers";
import { tripsMessage, tripsOf } from "@/lib/booking-text";
import { listFrom } from "@/lib/db";
import { driversPath } from "@/lib/drivers";
import { ConfirmButton, CopyBox } from "../ClientBits";
import { arubaDate, requireAdmin, Shell } from "../ui";
import { makeNewDriversLink } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Drivers" };

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function DriversAdminPage() {
  await requireAdmin();
  const link = `${await siteOrigin()}${await driversPath()}`;
  const today = arubaDate(), tomorrow = arubaDate(1);
  const all = await listFrom(today);
  const days = [["today", today], ["tomorrow", tomorrow]] as const;

  return (
    <Shell signedIn>
      <div className="drv-admin">
        <h1 className="adm-h1">Drivers</h1>

        <section className="adm-card">
          <h2>1. The drivers&apos; trips page</h2>
          <p>
            Post this link in your drivers&apos; WhatsApp group and pin it. It shows today&apos;s and tomorrow&apos;s trips
            (time, price, client, phone, pickup, drop-off, flight, notes) and updates by itself. Drivers can also turn on pop-up alerts from the page (🔔 at the top): new trips, changes, confirmations, cancellations, and the day&apos;s list at 7:00 and 20:00.
          </p>
          <CopyBox text={link} label="Copy the link" />
          <div className="adm-row">
            <a className="adm-btn" href={link} target="_blank" rel="noopener">Open the drivers&apos; page ↗</a>
            <form action={makeNewDriversLink}>
              <ConfirmButton className="adm-btn danger" message="Make a new link? The old link stops working, so you'll need to post the new one in the group.">
                Make a new link
              </ConfirmButton>
            </form>
          </div>
          <p className="drv-admin-hint">If the link ever gets to someone who shouldn&apos;t have it, press &quot;Make a new link&quot; and post the new one.</p>
        </section>

        <section className="adm-card">
          <h2>2. Send the trips to the group</h2>
          <p>Opens WhatsApp with the trips written out. Choose your drivers&apos; group and press send.</p>
          <div className="drv-send">
            {days.map(([label, day]) => {
              const trips = tripsOf(all, day);
              const text = tripsMessage(day, trips, link);
              return (
                <div key={day} className="drv-send-day">
                  <a className="btn btn-red" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">
                    Send {label}&apos;s trips ({trips.length})
                  </a>
                  <pre>{text}</pre>
                </div>
              );
            })}
          </div>
          <p className="drv-admin-hint">You can also send any other day from the calendar: pick the day and press &quot;Send to drivers&quot;.</p>
        </section>
      </div>
    </Shell>
  );
}
