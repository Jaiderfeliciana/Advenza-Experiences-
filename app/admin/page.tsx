import Image from "next/image";
import Link from "next/link";
import logo from "@/assets/images/logo.png";
import { adminConfigured, isSignedIn } from "@/lib/auth";
import { notifyConfigured } from "@/lib/notify";
import { dbConfigured, listBookings, type Booking, type BookingStatus } from "@/lib/db";
import { changeStatus, logout, removeBooking } from "./actions";
import { AutoRefresh, ConfirmButton } from "./ClientBits";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

const VIEWS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "new", label: "New requests" },
  { key: "past", label: "Past" },
  { key: "all", label: "All" },
] as const;
type View = (typeof VIEWS)[number]["key"];

const STATUS_LABEL: Record<BookingStatus, string> = { new: "New", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" };
const NEXT_STATUSES: BookingStatus[] = ["confirmed", "completed", "cancelled", "new"];

/** Today's date in Aruba, as YYYY-MM-DD. */
const arubaDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date(Date.now() + offsetDays * 86400000));

const niceDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const niceTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

function Shell({ children, signedIn }: { children: React.ReactNode; signedIn?: boolean }) {
  return (
    <>
      <header className="adm-top">
        <Link href="/" className="adm-brand">
          <span className="logo"><Image src={logo} alt="Advenza" width={132} height={132} /></span>
          <span>Bookings admin</span>
        </Link>
        {signedIn && (
          <form action={logout}><button type="submit" className="adm-link">Sign out</button></form>
        )}
      </header>
      <main className="adm-main">{children}</main>
    </>
  );
}

function Setup() {
  return (
    <Shell>
      <section className="adm-card adm-narrow">
        <h1>Finish setting up the admin panel</h1>
        <p>The panel needs two settings in the Vercel project, then a redeploy:</p>
        <ul>
          {!dbConfigured && <li><b>A database:</b> in Vercel, open the project&apos;s <b>Storage</b> tab and connect a free <b>Neon Postgres</b> database. It adds <code>DATABASE_URL</code> for you.</li>}
          {!adminConfigured() && <li><b>A password:</b> in <b>Settings → Environment Variables</b>, add <code>ADMIN_PASSWORD</code> with a password of at least 8 characters.</li>}
        </ul>
      </section>
    </Shell>
  );
}

function BookingCard({ b, today }: { b: Booking; today: string }) {
  const wa = b.phone.replace(/\D/g, "");
  const rows: [string, string][] = [
    ["When", `${niceDate(b.date)} at ${niceTime(b.time)}`],
    ["Service", b.service],
    ["Vehicle", b.vehicle],
    ["Passengers", String(b.pax)],
    ["Pickup", b.pickup],
    ["Drop-off", b.dropoff],
    ["Flight", [b.airline, b.flight].filter(Boolean).join(" ")],
    ["Activities", b.activities],
    ["Customer", b.name],
    ["Phone", b.phone],
    ["Email", b.email],
    ["Notes", b.notes],
    ["Received", new Date(b.created_at).toLocaleString("en-US", { timeZone: "America/Aruba", dateStyle: "medium", timeStyle: "short" })],
    ["Reference", `#${b.id}`],
  ];
  return (
    <details className={`adm-booking st-${b.status}`}>
      <summary>
        <span className="adm-time">{niceTime(b.time)}</span>
        <span className="adm-sum">
          <span className="adm-title">
            {b.service}
            <span className={`adm-pill st-${b.status}`}>{STATUS_LABEL[b.status]}</span>
            {b.date < today && b.status === "new" && <span className="adm-pill late">Past date</span>}
          </span>
          <span className="adm-meta">{b.vehicle} · {b.pax} pax · {b.name}</span>
          <span className="adm-meta">{b.pickup}{b.dropoff ? ` → ${b.dropoff}` : ""}</span>
        </span>
      </summary>
      <dl className="adm-dl">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="adm-actions">
        <div className="adm-status">
          {NEXT_STATUSES.filter((s) => s !== b.status).map((s) => (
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
          {wa.length >= 7 && <a className="adm-btn" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">WhatsApp customer</a>}
          <a className="adm-btn" href={`mailto:${b.email}?subject=${encodeURIComponent(`Your Advenza booking #${b.id}`)}`}>Email customer</a>
          <form action={removeBooking}>
            <input type="hidden" name="id" value={b.id} />
            <ConfirmButton className="adm-btn danger" message={`Delete booking #${b.id} for ${b.name}? This can't be undone.`}>Delete</ConfirmButton>
          </form>
        </div>
      </div>
    </details>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (!dbConfigured || !adminConfigured()) return <Setup />;

  if (!(await isSignedIn())) {
    return (
      <Shell>
        <section className="adm-card adm-narrow">
          <h1>Sign in</h1>
          <p>Enter the admin password to see bookings.</p>
          <LoginForm />
        </section>
      </Shell>
    );
  }

  const { view: v } = await searchParams;
  const view: View = VIEWS.some((x) => x.key === v) ? (v as View) : "upcoming";

  let all: Booking[] = [];
  let loadError = "";
  try {
    all = await listBookings();
  } catch (e) {
    console.error("Loading bookings failed", e);
    loadError = "Couldn't load bookings from the database. Try again in a moment.";
  }

  const today = arubaDate();
  const in7 = arubaDate(7);
  const live = all.filter((b) => b.status !== "cancelled");
  const stats = [
    { label: "New requests", value: all.filter((b) => b.status === "new").length },
    { label: "Rides today", value: live.filter((b) => b.date === today).length },
    { label: "Next 7 days", value: live.filter((b) => b.date >= today && b.date < in7).length },
  ];

  const shown = (() => {
    switch (view) {
      case "new": return all.filter((b) => b.status === "new");
      case "past": return all.filter((b) => b.date < today).reverse();
      case "all": return all;
      default: return all.filter((b) => b.date >= today && b.status !== "cancelled");
    }
  })();

  const groups = new Map<string, Booking[]>();
  shown.forEach((b) => groups.set(b.date, [...(groups.get(b.date) || []), b]));

  return (
    <Shell signedIn>
      <AutoRefresh />
      <div className="adm-stats">
        {stats.map((s) => (
          <div key={s.label} className="adm-stat"><b>{s.value}</b><span>{s.label}</span></div>
        ))}
      </div>

      {!notifyConfigured() && (
        <p className="adm-note">
          Email alerts for new bookings are off. To turn them on, add <code>RESEND_API_KEY</code> in Vercel&apos;s
          environment variables and redeploy.
        </p>
      )}

      <nav className="adm-tabs" aria-label="Filter bookings">
        {VIEWS.map((x) => (
          <Link key={x.key} href={`/admin?view=${x.key}`} className={x.key === view ? "on" : ""} aria-current={x.key === view ? "page" : undefined}>
            {x.label}
          </Link>
        ))}
      </nav>

      {loadError && <p className="adm-error" role="alert">{loadError}</p>}
      {!loadError && groups.size === 0 && <p className="adm-empty">No bookings here yet.</p>}

      {[...groups].map(([date, list]) => (
        <section key={date} className="adm-day">
          <h2>{date === today ? `Today · ${niceDate(date)}` : niceDate(date)}</h2>
          {list.map((b) => <BookingCard key={b.id} b={b} today={today} />)}
        </section>
      ))}
    </Shell>
  );
}
