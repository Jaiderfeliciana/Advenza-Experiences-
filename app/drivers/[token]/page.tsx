import Image from "next/image";
import { notFound } from "next/navigation";
import logo from "@/assets/images/logo.png";
import { AutoRefresh, ConfirmButton } from "@/app/admin/ClientBits";
import { driverTrip } from "./actions";
import { driverNote, niceDate, niceTime, shortVehicle, tripsOf } from "@/lib/booking-text";
import { dbConfigured, listFrom, SOURCES, type Booking } from "@/lib/db";
import { validDriversToken } from "@/lib/drivers";
import { currentDriversTopic } from "@/lib/driver-alerts";

export const dynamic = "force-dynamic";

const arubaDay = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date(Date.now() + offset * 86400000));
const maps = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place}, Aruba`)}`;

function Trip({ b, n, token }: { b: Booking; n: number; token: string }) {
  const wa = b.phone.replace(/\D/g, "");
  const flight = [b.airline, b.flight].filter(Boolean).join(" ");
  const note = driverNote(b.notes);
  return (
    <article className={`drv-trip${b.status === "new" ? " unconfirmed" : ""}`}>
      <div className="drv-when">
        <b>{niceTime(b.time)}</b>
        <span>#{n}</span>
      </div>
      <div className="drv-body">
        <div className="drv-title">
          {b.service}
          {b.vehicle && <span className="drv-car">{shortVehicle(b.vehicle)}</span>}
          {b.status === "new" && <span className="drv-flag">Not confirmed yet</span>}
        </div>
        <div className="drv-row drv-price">💵 {b.price != null ? <b>${b.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}</b> : "Price to be confirmed"}</div>
        <div className="drv-row">👤 <b>{b.name || "No name"}</b> · {b.pax} {b.pax === 1 ? "passenger" : "passengers"}</div>
        {b.phone && (
          <div className="drv-row">
            📞 <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`}>{b.phone}</a>
            {wa.length >= 7 && <a className="drv-wa" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">WhatsApp</a>}
          </div>
        )}
        <div className="drv-row drv-route">
          <span>📍 {b.pickup ? <a href={maps(b.pickup)} target="_blank" rel="noopener">{b.pickup}</a> : "Pickup to be confirmed"}</span>
          {b.dropoff && <span>🏁 <a href={maps(b.dropoff)} target="_blank" rel="noopener">{b.dropoff}</a></span>}
        </div>
        {flight && <div className="drv-row">✈️ {flight}</div>}
        {b.activities && <div className="drv-row">🗺 {b.activities}</div>}
        {b.email && <div className="drv-row">✉️ <a href={`mailto:${b.email}`}>{b.email}</a></div>}
        {note && <div className="drv-row drv-note">📝 {note}</div>}
        <div className="drv-row drv-ref">
          Booking #{b.id} · booked via {SOURCES.find((x) => x.key === b.source)?.label || b.source}{b.ref && !b.ref.startsWith("mail:") ? ` · ref ${b.ref}` : ""}
          {b.partner_name ? ` · partner ${b.partner_name}` : ""}
        </div>
        {b.notes.trim() && (
          <details className="drv-full">
            <summary>All booking notes &amp; the original message</summary>
            <pre>{b.notes.trim()}</pre>
          </details>
        )}
        <form action={driverTrip} className="drv-acts">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="id" value={b.id} />
          {b.status === "new" ? (
            <button type="submit" name="act" value="confirm" className="drv-btn drv-ok">✅ Confirm trip</button>
          ) : (
            <span className="drv-done">✓ Confirmed</span>
          )}
          <ConfirmButton name="act" value="delete" className="drv-btn drv-del" message={`Delete trip #${n} (${niceTime(b.time)} · ${b.name || b.service})? It will be cancelled and the owner gets an alert.`}>
            🗑 Delete
          </ConfirmButton>
        </form>
      </div>
    </article>
  );
}

export default async function DriversPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!dbConfigured || !(await validDriversToken(token))) notFound();
  const topic = await currentDriversTopic();
  const today = arubaDay(), tomorrow = arubaDay(1);
  const all = await listFrom(today);
  const days: [string, string, Booking[]][] = [
    ["Today", today, tripsOf(all, today)],
    ["Tomorrow", tomorrow, tripsOf(all, tomorrow)],
  ];
  const updated = new Intl.DateTimeFormat("en-US", { timeZone: "America/Aruba", hour: "numeric", minute: "2-digit" }).format(new Date());

  return (
    <main className="drv-main">
      <AutoRefresh every={60} />
      <header className="drv-head">
        <span className="logo"><Image src={logo} alt="Advenza" width={132} height={132} priority /></span>
        <div>
          <h1>Trips</h1>
          <p>Updates by itself · last update {updated}</p>
        </div>
      </header>
      <details className="drv-alerts">
        <summary>🔔 Get pop-up alerts on your phone</summary>
        <p>Your phone pops up for every new trip, change, confirmation and cancellation, plus today&apos;s list at 7:00 and tomorrow&apos;s at 20:00.</p>
        <ol>
          <li>Install the free <b>ntfy</b> app: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a> or{" "}
            <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a>. Allow notifications.</li>
          <li>Tap <a className="drv-btn drv-ok drv-sub" href={`ntfy://ntfy.sh/${topic}`}>Subscribe</a> or, in the app, tap <b>+</b> and type this name exactly:
            <code>{topic}</code></li>
          <li>Keep this name private: anyone who has it gets the alerts.</li>
        </ol>
      </details>
      {days.map(([label, day, trips]) => (
        <section key={day} className="drv-day">
          <h2>
            {label} <span>{niceDate(day, { weekday: "long", day: "numeric", month: "long" })}</span>
            <em>
              {trips.length} trip{trips.length === 1 ? "" : "s"}
              {trips.some((b) => b.price != null) && ` · $${trips.reduce((t, b) => t + (b.price ?? 0), 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`}
            </em>
          </h2>
          {trips.length === 0 ? <p className="drv-empty">No trips.</p> : trips.map((b, i) => <Trip key={b.id} b={b} n={i + 1} token={token} />)}
        </section>
      ))}
    </main>
  );
}
