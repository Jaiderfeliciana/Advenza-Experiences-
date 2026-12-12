import { headers } from "next/headers";
import Link from "next/link";
import { adminConfigured, isSignedIn } from "@/lib/auth";
import { niceDate, niceTime, shortVehicle, tripsMessage, tripsOf } from "@/lib/booking-text";
import { driversPath } from "@/lib/drivers";
import { dbConfigured, getSettings, listBookings, listCommissions, listPartners, type Booking } from "@/lib/db";
import { notifyConfigured } from "@/lib/notify";
import { quickAddFromMessage } from "./actions";
import { AutoRefresh, QuickPaste } from "./ClientBits";
import LoginForm from "./LoginForm";
import { arubaDate, BookingCard, money, Shell } from "./ui";

export const dynamic = "force-dynamic";

const VIEWS = [
  { key: "calendar", label: "Calendar" },
  { key: "upcoming", label: "Upcoming" },
  { key: "new", label: "New requests" },
  { key: "past", label: "Past" },
  { key: "all", label: "All" },
] as const;
type View = (typeof VIEWS)[number]["key"];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isYmd = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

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

function Calendar({ all, month, day, today, open, driversLink }: {
  all: Booking[]; month: string; day: string; today: string; open: number; driversLink: string;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7)); // weeks start on Monday
  const prev = ymd(new Date(y, m - 2, 1)).slice(0, 7);
  const next = ymd(new Date(y, m, 1)).slice(0, 7);
  const href = (mo: string, d: string) => `/admin?view=calendar&month=${mo}&day=${d}`;

  const byDay = new Map<string, Booking[]>();
  all.forEach((b) => byDay.set(b.date, [...(byDay.get(b.date) || []), b]));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  const dayList = byDay.get(day) || [];

  return (
    <div className="adm-cal-wrap">
      <section className="adm-cal" aria-label="Calendar">
        <div className="adm-cal-head">
          <Link href={href(prev, `${prev}-01`)} className="adm-btn" aria-label="Previous month">‹</Link>
          <h2>{MONTHS[m - 1]} {y}</h2>
          <Link href={href(next, `${next}-01`)} className="adm-btn" aria-label="Next month">›</Link>
          <Link href={href(today.slice(0, 7), today)} className="adm-btn">Today</Link>
        </div>
        <div className="adm-grid">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <div key={w} className="adm-wd">{w}</div>)}
          {cells.map((d) => {
            const k = ymd(d);
            const list = byDay.get(k) || [];
            const live = list.filter((b) => b.status !== "cancelled");
            const cls = ["adm-day-cell", d.getMonth() !== m - 1 && "out", k === today && "today", k === day && "sel"].filter(Boolean).join(" ");
            return (
              <Link key={k} href={href(month, k)} className={cls} aria-label={`${niceDate(k)}, ${live.length} rides`} scroll={false}>
                <span className="n">{d.getDate()}</span>
                {list.slice(0, 3).map((b) => (
                  <span key={b.id} className={`chip st-${b.status}`}>{niceTime(b.time).replace(":00", "")} {shortVehicle(b.vehicle)}</span>
                ))}
                {list.length > 3 && <span className="more">+{list.length - 3} more</span>}
                {live.length > 0 && <span className="adm-dots">{live.map((b) => <i key={b.id} />)}</span>}
              </Link>
            );
          })}
        </div>
      </section>

      <section className="adm-day" id="day">
        <div className="adm-row adm-day-head">
          <h2>{day === today ? `Today · ${niceDate(day, { weekday: "long", day: "numeric", month: "long" })}` : niceDate(day)}</h2>
          <a
            className="adm-btn adm-send-drivers"
            href={`https://wa.me/?text=${encodeURIComponent(tripsMessage(day, tripsOf(all, day), driversLink))}`}
            target="_blank" rel="noopener" title="Opens WhatsApp with this day's trips: choose your drivers' group"
          >
            Send to drivers
          </a>
        </div>
        {dayList.length === 0 && <p className="adm-empty">No rides on this day.</p>}
        {dayList.map((b) => <BookingCard key={b.id} b={b} today={today} open={b.id === open} />)}
      </section>
    </div>
  );
}

export default async function AdminPage({
  searchParams,
}: { searchParams: Promise<{ view?: string; month?: string; day?: string; open?: string }> }) {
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

  const q = await searchParams;
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const driversLink = `${h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https")}://${host}${await driversPath().catch(() => "")}`;
  const view: View = VIEWS.some((x) => x.key === q.view) ? (q.view as View) : "calendar";
  const today = arubaDate();
  const day = isYmd(q.day) ? q.day! : today;
  const month = q.month && /^\d{4}-\d{2}$/.test(q.month) ? q.month : day.slice(0, 7);

  let all: Booking[] = [];
  let loadError = "";
  try {
    all = await listBookings();
  } catch (e) {
    console.error("Loading bookings failed", e);
    loadError = "Couldn't load bookings from the database. Try again in a moment.";
  }

  const in7 = arubaDate(7);
  const live = all.filter((b) => b.status !== "cancelled");
  const stats = [
    { label: "New requests", value: String(all.filter((b) => b.status === "new").length), href: "/admin?view=new" },
    { label: "Rides today", value: String(live.filter((b) => b.date === today).length), href: `/admin?view=calendar&day=${today}` },
    { label: "Next 7 days", value: String(live.filter((b) => b.date >= today && b.date < in7).length), href: "/admin?view=upcoming" },
  ];

  const list = (() => {
    switch (view) {
      case "new": return all.filter((b) => b.status === "new");
      case "past": return all.filter((b) => b.date < today).reverse();
      case "all": return all;
      default: return all.filter((b) => b.date >= today && b.status !== "cancelled");
    }
  })();
  // Revenue = price of confirmed and completed bookings (the same rule as the Revenue page).
  const earned = all.filter((b) => (b.status === "confirmed" || b.status === "completed") && b.price != null);
  const sum = (f: (b: Booking) => boolean) => earned.filter(f).reduce((t, b) => t + (b.price ?? 0), 0);
  const thisMonth = today.slice(0, 7);
  const lastMonth = (() => { const [y, m] = thisMonth.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();
  let owed = 0;
  try {
    const [rows, partners, settings] = await Promise.all([listCommissions(), listPartners(), getSettings()]);
    const std = Number(settings.commission_rate?.v ?? 15) || 0;
    const rate = new Map(partners.map((x) => [x.id, x.rate ?? std]));
    owed = rows.filter((r) => r.partner_id && !r.paid && r.amount != null)
      .reduce((t, r) => t + Math.round((r.amount ?? 0) * (rate.get(r.partner_id!) ?? std)) / 100, 0);
  } catch { /* the revenue strip still shows without it */ }
  const monthRev = sum((b) => b.date.startsWith(thisMonth));
  const lastRev = sum((b) => b.date.startsWith(lastMonth));
  const change = lastRev > 0 ? Math.round(((monthRev - lastRev) / lastRev) * 100) : null;
  const revenue = [
    { label: "Today", value: money(sum((b) => b.date === today)), href: `/admin?view=calendar&day=${today}` },
    { label: `${MONTHS[Number(thisMonth.slice(5)) - 1]} so far`, value: money(monthRev), href: "/admin/revenue",
      note: change == null ? undefined : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change)}% vs ${MONTHS[Number(lastMonth.slice(5)) - 1]}` },
    { label: `${today.slice(0, 4)} so far`, value: money(sum((b) => b.date.startsWith(today.slice(0, 4)))), href: `/admin/revenue?p=${today.slice(0, 4)}` },
    { label: "Owed to partners", value: money(owed), href: "/admin/partners" },
  ];

  const groups = new Map<string, Booking[]>();
  list.forEach((b) => groups.set(b.date, [...(groups.get(b.date) || []), b]));

  return (
    <Shell signedIn>
      <AutoRefresh />
      <div className="adm-stats">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="adm-stat"><b>{s.value}</b><span>{s.label}</span></Link>
        ))}
      </div>

      {!loadError && (
        <section className="adm-rev" aria-label="Revenue">
          <div className="adm-rev-head">
            <h2>Revenue</h2>
            <Link href="/admin/revenue">See the full revenue →</Link>
          </div>
          <div className="adm-rev-grid">
            {revenue.map((r) => (
              <Link key={r.label} href={r.href} className="adm-rev-item">
                <span>{r.label}</span>
                <b>{r.value}</b>
                {r.note && <small className={r.note.startsWith("▲") ? "up" : "down"}>{r.note}</small>}
              </Link>
            ))}
          </div>
          <p>Counts confirmed and completed bookings that have a price.</p>
        </section>
      )}

      {!notifyConfigured() && (
        <p className="adm-note">
          Email alerts for new bookings are off. To turn them on, add <code>RESEND_API_KEY</code> in Vercel&apos;s
          environment variables and redeploy.
        </p>
      )}

      {!loadError && <QuickPaste action={quickAddFromMessage} />}

      <div className="adm-row adm-toolbar">
        <nav className="adm-tabs" aria-label="Views">
          {VIEWS.map((x) => (
            <Link key={x.key} href={`/admin?view=${x.key}`} className={x.key === view ? "on" : ""} aria-current={x.key === view ? "page" : undefined}>
              {x.label}
            </Link>
          ))}
        </nav>
        <Link href={`/admin/booking/new?day=${view === "calendar" ? day : today}`} className="btn btn-red adm-new">+ New booking</Link>
      </div>

      {loadError && <p className="adm-error" role="alert">{loadError}</p>}

      {!loadError && view === "calendar" && (
        <Calendar all={all} month={month} day={day} today={today} open={Number(q.open) || 0} driversLink={driversLink} />
      )}

      {!loadError && view !== "calendar" && (
        <>
          {groups.size === 0 && <p className="adm-empty">No bookings here yet.</p>}
          {[...groups].map(([date, items]) => (
            <section key={date} className="adm-day">
              <h2>{date === today ? `Today · ${niceDate(date)}` : niceDate(date)}</h2>
              {items.map((b) => <BookingCard key={b.id} b={b} today={today} />)}
            </section>
          ))}
        </>
      )}

    </Shell>
  );
}
