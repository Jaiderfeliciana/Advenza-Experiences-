import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import logo from "@/assets/images/logo.png";
import { adminConfigured, isSignedIn, payPath } from "@/lib/auth";
import { siteOrigin } from "@/lib/driver-alerts";
import { niceDate, niceTime, shortVehicle } from "@/lib/booking-text";
import { dbConfigured, SOURCES, type Booking, type BookingStatus } from "@/lib/db";
import { CREATED_BY, PLANNER_URL } from "@/lib/site";
import { changeStatus, logout, removeBooking, rereadEmail } from "./actions";
import AdminIntro from "./AdminIntro";
import { ConfirmButton } from "./ClientBits";

export const STATUS_LABEL: Record<BookingStatus, string> = { new: "New", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" };

/** Today's date in Aruba, as YYYY-MM-DD. */
export const arubaDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date(Date.now() + offsetDays * 86400000));

export const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Partners for the booking form's Partner choice. */
export async function partnerOptions() {
  const { fullName, listPartners } = await import("@/lib/db");
  return (await listPartners().catch(() => []))
    .map((p) => ({ id: p.id, label: [fullName(p), p.company].filter(Boolean).join(" · ") || `Partner #${p.id}` }));
}

/** For pages other than /admin itself: send people who are not signed in to the sign-in page. */
export async function requireAdmin() {
  if (!dbConfigured || !adminConfigured() || !(await isSignedIn())) redirect("/admin");
}

export function Shell({ children, signedIn }: { children: React.ReactNode; signedIn?: boolean }) {
  return (
    <>
      {signedIn && (
        <>
          {/* Hide the panel before the first paint when the opening is about to play (full page loads). */}
          <script
            dangerouslySetInnerHTML={{
              __html: `try{if(!sessionStorage.getItem("advenzaIntro")&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("adm-intro")}catch(e){}`,
            }}
          />
          <AdminIntro />
        </>
      )}
      <header className="adm-top">
        <Link href="/admin" className="adm-brand">
          <span className="logo"><Image src={logo} alt="Advenza" width={132} height={132} /></span>
          <span>Bookings admin</span>
        </Link>
        {signedIn && (
          <div className="adm-row">
            <Link href="/admin/revenue" className="adm-link">Revenue</Link>
            <Link href="/admin/partners" className="adm-link">Partners</Link>
            <Link href="/admin/drivers" className="adm-link">Drivers</Link>
            <Link href="/admin/connect" className="adm-link" title="Viator emails and Google Calendar">Viator &amp; Calendar</Link>
            <a href={PLANNER_URL} target="_blank" rel="noopener" className="adm-link" title="Renato email imports (claude.ai planner)">Email imports ↗</a>
            <form action={logout}><button type="submit" className="adm-link">Sign out</button></form>
          </div>
        )}
      </header>
      <main className="adm-main">{children}</main>
      {CREATED_BY.name && (
        <footer className="adm-credit">
          Made &amp; powered by{" "}
          {CREATED_BY.url ? <a href={CREATED_BY.url} target="_blank" rel="noopener">{CREATED_BY.name}</a> : CREATED_BY.name}
        </footer>
      )}
    </>
  );
}

const sourceLabel = (s: string) => SOURCES.find((x) => x.key === s)?.label || s;

export function BookingCard({ b, today, open, showDate }: { b: Booking; today: string; open?: boolean; showDate?: boolean }) {
  const wa = b.phone.replace(/\D/g, "");
  const payUrl = `${siteOrigin()}${payPath(b.id)}`;
  const payText = `Hi${b.name ? ` ${b.name.split(" ")[0]}` : ""}! Your Advenza ride #${b.id} on ${niceDate(b.date, { weekday: "short", day: "numeric", month: "short" })} at ${niceTime(b.time)} is confirmed ✅${b.price != null ? ` Amount: ${money(b.price)} USD.` : ""}\n\nYou can pay securely online here:\n${payUrl}`;
  const rows: [string, string][] = [
    ["When", `${niceDate(b.date)} at ${niceTime(b.time)}`],
    ["Service", b.service],
    ["Vehicle", b.vehicle],
    ["Passengers", String(b.pax)],
    ["Price", b.price != null ? money(b.price) : ""],
    ["Partner", b.partner_name || ""],
    ["Pickup", b.pickup],
    ["Drop-off", b.dropoff],
    ["Flight", [b.airline, b.flight].filter(Boolean).join(" ")],
    ["Activities", b.activities],
    ["Customer", b.name],
    ["Phone", b.phone],
    ["Email", b.email],
    ["Notes", b.notes],
    ["Booked via", sourceLabel(b.source) + (b.ref ? ` · ${b.ref}` : "")],
    ["Received", new Date(b.created_at).toLocaleString("en-US", { timeZone: "America/Aruba", dateStyle: "medium", timeStyle: "short" })],
    ["Reference", `#${b.id}`],
    ["Payment page", payUrl],
  ];
  return (
    <details className={`adm-booking st-${b.status}`} open={open} id={`b${b.id}`}>
      <summary>
        <span className="adm-time">{niceTime(b.time)}</span>
        <span className="adm-sum">
          <span className="adm-title">
            {b.service}
            <span className={`adm-pill st-${b.status}`}>{STATUS_LABEL[b.status]}</span>
            {b.source !== "website" && <span className="adm-pill src">{sourceLabel(b.source)}</span>}
            {b.date < today && b.status === "new" && <span className="adm-pill late">Past date</span>}
          </span>
          <span className="adm-meta">
            {showDate && `${niceDate(b.date, { weekday: "short", day: "numeric", month: "short" })} · `}
            {shortVehicle(b.vehicle)} · {b.pax} pax · {b.name || "No name"}{b.price != null ? ` · ${money(b.price)}` : ""}
          </span>
          <span className="adm-meta">{b.pickup}{b.dropoff ? ` → ${b.dropoff}` : ""}</span>
        {b.status === "new" && (
          <span className="adm-quick">
            <form action={changeStatus}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="status" value="confirmed" />
              <button type="submit" className="adm-btn primary">Confirm</button>
            </form>
            <form action={removeBooking}>
              <input type="hidden" name="id" value={b.id} />
              <ConfirmButton className="adm-btn danger" message={`Delete booking #${b.id}${b.name ? ` for ${b.name}` : ""}? This can't be undone.`}>Delete</ConfirmButton>
            </form>
          </span>
        )}
        </span>
      </summary>
      <dl className="adm-dl">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="adm-actions">
        <div className="adm-status">
          {(["confirmed", "completed", "cancelled", "new"] as BookingStatus[]).filter((s) => s !== b.status).map((s) => (
            <form key={s} action={changeStatus}>
              <input type="hidden" name="id" value={b.id} />
              <input type="hidden" name="status" value={s} />
              <button type="submit" className={`adm-btn ${s === "confirmed" ? "primary" : ""}`}>
                {s === "new" ? "Mark as new" : `Mark ${STATUS_LABEL[s].toLowerCase()}`}
              </button>
            </form>
          ))}
        </div>
        <div className="adm-status">
          <Link className="adm-btn" href={`/admin/booking/${b.id}`}>Edit</Link>
          {b.notes.includes("\nEmail:\n") && (!b.name || !b.phone || !b.pickup) && (
            <form action={rereadEmail}>
              <input type="hidden" name="id" value={b.id} />
              <button type="submit" className="adm-btn primary">Read the email again</button>
            </form>
          )}
          {wa.length >= 7 && <a className="adm-btn" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">WhatsApp customer</a>}
          {(b.status === "confirmed" || b.status === "completed") && wa.length >= 7 && (
            <a className="adm-btn primary" href={`https://wa.me/${wa}?text=${encodeURIComponent(payText)}`} target="_blank" rel="noopener">💳 Send payment link</a>
          )}
          {(b.status === "confirmed" || b.status === "completed") && b.email && (
            <a className="adm-btn" href={`mailto:${b.email}?subject=${encodeURIComponent(`Your Advenza ride #${b.id} is confirmed`)}&body=${encodeURIComponent(payText)}`}>💳 Email payment link</a>
          )}
          {b.email && <a className="adm-btn" href={`mailto:${b.email}?subject=${encodeURIComponent(`Your Advenza booking #${b.id}`)}`}>Email customer</a>}
          <form action={removeBooking}>
            <input type="hidden" name="id" value={b.id} />
            <ConfirmButton className="adm-btn danger" message={`Delete booking #${b.id}${b.name ? ` for ${b.name}` : ""}? This can't be undone.`}>Delete</ConfirmButton>
          </form>
        </div>
      </div>
    </details>
  );
}
