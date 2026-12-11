"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { savePrices } from "./actions";

export type MissingRow = {
  id: number; date: string; time: string; service: string; vehicle: string; pax: number; name: string; source: string;
  suggested: number | null;
};

const nice = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** All confirmed/completed bookings without a price, with a box to type each price and save them in one go. */
export default function MissingPrices({ rows }: { rows: MissingRow[] }) {
  const router = useRouter();
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const filled = rows.filter((r) => prices[r.id]?.trim() && Number(prices[r.id].replace(/[$,\s]/g, "")) >= 0);
  const withSuggestion = rows.filter((r) => r.suggested != null && !prices[r.id]);

  const save = () => start(async () => {
    const list = filled.map((r) => ({ id: r.id, price: Number(prices[r.id].replace(/[$,\s]/g, "")) }));
    const res = await savePrices(list);
    if (res.error) { setMsg(res.error); return; }
    setMsg(`Saved ${res.saved} price${res.saved === 1 ? "" : "s"}.`);
    setPrices({});
    router.refresh();
  });

  return (
    <section className="rv-card rv-missing">
      <div className="adm-row rv-missing-head">
        <h2>⚠ {rows.length} confirmed or completed booking{rows.length === 1 ? " has" : "s have"} no price, so {rows.length === 1 ? "it isn't" : "they aren't"} counted</h2>
        {withSuggestion.length > 0 && (
          <button type="button" className="adm-btn" onClick={() => setPrices((p) => ({ ...p, ...Object.fromEntries(withSuggestion.map((r) => [r.id, String(r.suggested)])) }))}>
            Fill in all {withSuggestion.length} suggested price{withSuggestion.length === 1 ? "" : "s"}
          </button>
        )}
      </div>
      <p className="rv-muted">
        Type the price the client paid (for Viator: the Net Rate). Suggested prices come from the rates on your website (one way / 3 hours): check them before saving.
      </p>
      <div className="rv-missing-wrap">
        <table className="rv-missing-table">
          <thead><tr><th>Booking</th><th>Date</th><th>Service</th><th>Vehicle</th><th>Pax</th><th>Client</th><th>Price (USD)</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/admin/booking/${r.id}`}>#{r.id}</Link></td>
                <td>{nice(r.date)}{r.time ? ` · ${r.time}` : ""}</td>
                <td>{r.service}</td>
                <td>{r.vehicle || "—"}</td>
                <td>{r.pax}</td>
                <td>{r.name || "—"}</td>
                <td className="rv-price">
                  <span>$</span>
                  <input
                    inputMode="decimal" placeholder={r.suggested != null ? String(r.suggested) : "Price"} aria-label={`Price for booking ${r.id}`}
                    value={prices[r.id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [r.id]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === "Enter" && filled.length) save(); }}
                  />
                  {r.suggested != null && !prices[r.id] && (
                    <button type="button" className="rv-suggest" onClick={() => setPrices((p) => ({ ...p, [r.id]: String(r.suggested) }))}>
                      Use ${r.suggested}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adm-row">
        <button type="button" className="adm-btn primary" disabled={!filled.length || pending} onClick={save}>
          {pending ? "Saving…" : filled.length ? `Save ${filled.length} price${filled.length === 1 ? "" : "s"}` : "Type a price to save"}
        </button>
        {msg && <span className="rv-saved" role="status">{msg}</span>}
      </div>
    </section>
  );
}
