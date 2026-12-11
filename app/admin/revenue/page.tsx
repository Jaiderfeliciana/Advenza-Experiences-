import Link from "next/link";
import { getSettings, listBookings, listCommissions, listPartners, SOURCES, type Booking } from "@/lib/db";
import { arubaDate, requireAdmin, Shell } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revenue" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const usd2 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const shiftMonth = (key: string, by: number) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return ym(d.getUTCFullYear(), d.getUTCMonth() + 1);
};

/** Money that counts as earned: confirmed and completed bookings that have a price. */
const counts = (b: Booking) => (b.status === "confirmed" || b.status === "completed") && b.price != null;

function Bars({ title, rows, total }: { title: string; rows: [string, number, number][]; total: number }) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return (
    <section className="rv-card">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="adm-empty">No revenue in this period.</p> : (
        <ul className="rv-hbars">
          {rows.map(([label, value, n]) => (
            <li key={label} title={`${label}: ${usd2(value)} from ${n} booking${n === 1 ? "" : "s"}`}>
              <span className="rv-hl">{label}</span>
              <span className="rv-track"><span style={{ width: `${(value / max) * 100}%` }} /></span>
              <span className="rv-hv">{usd(value)} <small>{total ? Math.round((value / total) * 100) : 0}%</small></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function RevenuePage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireAdmin();
  const q = await searchParams;
  const today = arubaDate();
  const thisMonth = today.slice(0, 7);
  const p = q.p && /^(all|\d{4}|\d{4}-\d{2})$/.test(q.p) ? q.p : thisMonth;

  const [all, rows, partners, settings] = await Promise.all([listBookings(), listCommissions(), listPartners(), getSettings()]);
  const inPeriod = (date: string) => p === "all" || date.startsWith(p);
  const label = p === "all" ? "All time" : p.length === 4 ? p : `${FULL[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}`;

  const period = all.filter((b) => inPeriod(b.date));
  const earned = period.filter(counts);
  const revenue = earned.reduce((s, b) => s + (b.price ?? 0), 0);
  const pending = period.filter((b) => b.status === "new");
  const pendingValue = pending.reduce((s, b) => s + (b.price ?? 0), 0);
  const cancelled = period.filter((b) => b.status === "cancelled");
  const noPrice = period.filter((b) => (b.status === "confirmed" || b.status === "completed") && b.price == null);
  const upcoming = all.filter((b) => b.status === "confirmed" && b.date >= today && b.price != null);

  const defaultRate = Number(settings.commission_rate?.v ?? 15) || 0;
  const rateOf = new Map(partners.map((x) => [x.id, x.rate ?? defaultRate]));
  const commission = rows
    .filter((r) => r.partner_id && r.amount != null && inPeriod(r.booking_date))
    .reduce((s, r) => s + Math.round((r.amount ?? 0) * (rateOf.get(r.partner_id!) ?? defaultRate)) / 100, 0);

  // 12 months ending at the chosen month (or the whole chosen year).
  const end = p === "all" ? thisMonth : p.length === 4 ? `${p}-12` : p;
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(end, i - 11));
  const monthly = months.map((m) => {
    const bs = all.filter((b) => b.date.startsWith(m) && counts(b));
    return { m, value: bs.reduce((s, b) => s + (b.price ?? 0), 0), n: bs.length };
  });
  const maxMonth = Math.max(...monthly.map((x) => x.value), 1);
  const step = maxMonth > 20000 ? 10000 : maxMonth > 8000 ? 2000 : maxMonth > 2000 ? 1000 : maxMonth > 500 ? 250 : 100;
  const top = Math.ceil(maxMonth / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).filter((_, i, a) => a.length <= 6 || i % 2 === 0);

  const group = (key: (b: Booking) => string): [string, number, number][] => {
    const m = new Map<string, [number, number]>();
    earned.forEach((b) => { const k = key(b) || "Other"; const v = m.get(k) || [0, 0]; m.set(k, [v[0] + (b.price ?? 0), v[1] + 1]); });
    return [...m].map(([k, [v, n]]) => [k, v, n] as [string, number, number]).sort((a, b) => b[1] - a[1]);
  };
  const srcLabel = (s: string) => SOURCES.find((x) => x.key === s)?.label || s;

  const [y] = p.length === 7 ? p.split("-").map(Number) : [Number(p.length === 4 ? p : today.slice(0, 4)), 0];
  const nav = p.length === 7
    ? { prev: shiftMonth(p, -1), next: shiftMonth(p, 1) }
    : p.length === 4 ? { prev: String(y - 1), next: String(y + 1) } : null;

  const kpis: { label: string; value: string; note?: string; hot?: boolean }[] = [
    { label: "Revenue", value: usd2(revenue), note: `${earned.length} confirmed or completed booking${earned.length === 1 ? "" : "s"}`, hot: true },
    { label: "Average per booking", value: earned.length ? usd2(revenue / earned.length) : "—" },
    { label: "Partner commissions", value: usd2(commission), note: "from the Partners sheet" },
    { label: "After commissions", value: usd2(revenue - commission) },
    { label: "Waiting for confirmation", value: usd2(pendingValue), note: `${pending.length} new request${pending.length === 1 ? "" : "s"}, not counted yet` },
    { label: "Booked ahead", value: usd2(upcoming.reduce((s, b) => s + (b.price ?? 0), 0)), note: `${upcoming.length} confirmed ride${upcoming.length === 1 ? "" : "s"} from today on` },
  ];

  return (
    <Shell signedIn>
      <div className="rv">
        <div className="adm-row rv-head">
          <h1>Revenue · {label}</h1>
          <div className="adm-row">
            {nav && <Link className="adm-btn" href={`/admin/revenue?p=${nav.prev}`} aria-label="Previous">‹</Link>}
            <nav className="adm-tabs" aria-label="Period">
              <Link href="/admin/revenue" className={p === thisMonth ? "on" : ""}>This month</Link>
              <Link href={`/admin/revenue?p=${p.length === 7 ? p.slice(0, 4) : y}`} className={p.length === 4 ? "on" : ""}>Year</Link>
              <Link href="/admin/revenue?p=all" className={p === "all" ? "on" : ""}>All time</Link>
            </nav>
            {nav && <Link className="adm-btn" href={`/admin/revenue?p=${nav.next}`} aria-label="Next">›</Link>}
          </div>
        </div>

        <div className="rv-kpis">
          {kpis.map((k) => (
            <div key={k.label} className={k.hot ? "hot" : ""}>
              <span>{k.label}</span>
              <b>{k.value}</b>
              {k.note && <small>{k.note}</small>}
            </div>
          ))}
        </div>

        {noPrice.length > 0 && (
          <p className="adm-note">
            ⚠ {noPrice.length} confirmed or completed booking{noPrice.length === 1 ? " has" : "s have"} no price, so {noPrice.length === 1 ? "it isn't" : "they aren't"} counted.
            Open {noPrice.length === 1 ? "it" : "them"} and add the price:{" "}
            {noPrice.slice(0, 8).map((b, i) => (
              <span key={b.id}>{i > 0 && ", "}<Link href={`/admin/booking/${b.id}`}>#{b.id} {b.name || b.service}</Link></span>
            ))}
            {noPrice.length > 8 && " …"}
          </p>
        )}
        {cancelled.length > 0 && <p className="rv-muted">{cancelled.length} cancelled booking{cancelled.length === 1 ? "" : "s"} in this period, not counted.</p>}

        <section className="rv-card">
          <h2>Revenue per month</h2>
          <div className="rv-chart" role="img" aria-label={`Revenue per month, ${monthly.map((x) => `${FULL[Number(x.m.slice(5)) - 1]} ${x.m.slice(0, 4)} ${usd(x.value)}`).join(", ")}`}>
            <div className="rv-grid">
              {ticks.slice().reverse().map((t) => (
                <div key={t} style={{ bottom: `${(t / top) * 100}%` }}><span>{usd(t)}</span></div>
              ))}
            </div>
            <div className="rv-cols">
              {monthly.map((x) => (
                <Link key={x.m} href={`/admin/revenue?p=${x.m}`} className={`rv-col${x.m === p ? " on" : ""}`}>
                  <span className="rv-bar" style={{ height: `${(x.value / top) * 100}%` }} />
                  <span className="rv-tip">
                    <b>{FULL[Number(x.m.slice(5)) - 1]} {x.m.slice(0, 4)}</b>
                    {usd2(x.value)} · {x.n} booking{x.n === 1 ? "" : "s"}
                  </span>
                </Link>
              ))}
            </div>
            <div className="rv-xs">
              {monthly.map((x) => <span key={x.m}>{MONTHS[Number(x.m.slice(5)) - 1]}{(x.m.endsWith("-01") || x === monthly[0]) && <i className="rv-yr"> ’{x.m.slice(2, 4)}</i>}</span>)}
            </div>
          </div>
          <details className="rv-table">
            <summary>Show as a table</summary>
            <table>
              <thead><tr><th>Month</th><th>Bookings</th><th>Revenue</th></tr></thead>
              <tbody>
                {monthly.map((x) => (
                  <tr key={x.m}><td>{FULL[Number(x.m.slice(5)) - 1]} {x.m.slice(0, 4)}</td><td>{x.n}</td><td>{usd2(x.value)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>

        <div className="rv-split">
          <Bars title="By service" rows={group((b) => b.service)} total={revenue} />
          <Bars title="Where bookings came from" rows={group((b) => srcLabel(b.source))} total={revenue} />
          <Bars title="By vehicle" rows={group((b) => b.vehicle)} total={revenue} />
        </div>
      </div>
    </Shell>
  );
}
