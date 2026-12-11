"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ADMIN_SERVICES, fullName } from "@/lib/booking-text";
import type { Commission, Partner } from "@/lib/db";
import { PARTNER_COMPANIES } from "@/lib/site";
import {
  newCommissionRow, newPartnerRow, removeCommissionRow, removePartnerRow,
  saveCommissionRate, saveCommissionRow, savePartnerRow, settlePartnerRow,
} from "./actions";

type P = Omit<Partner, "created_at">;
const VIA = ["Website", "WhatsApp", "Viator", "Phone", "Email", "Walk-in", "Other"];

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const arubaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date());
const toNum = (s: string) => (s.trim() === "" ? null : Number(s));
const partnerLabel = (p: P) => [fullName(p), p.company].filter(Boolean).join(" · ") || `Partner #${p.id}`;

/** Saves a row a moment after the last change, so typing doesn't send a request per key. */
function useAutosave<T extends { id: number }>(save: (row: T) => Promise<void>, onState: (s: string) => void) {
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (row: T, delay = 600) => {
    clearTimeout(timers.current.get(row.id));
    onState("Saving…");
    timers.current.set(row.id, setTimeout(() => {
      save(row).then(() => onState("All changes saved"), (e) => onState(`Not saved: ${(e as Error).message}`));
    }, delay));
  };
}

export default function Sheets({ initialRate, initialRows, initialPartners }: {
  initialRate: number; initialRows: Commission[]; initialPartners: P[];
}) {
  const [tab, setTab] = useState<"commissions" | "partners">("commissions");
  const [rate, setRate] = useState(String(initialRate));
  const [rows, setRows] = useState(initialRows);
  const [partners, setPartners] = useState(initialPartners);
  const [status, setStatus] = useState("");
  const saveRow = useAutosave<Commission>(saveCommissionRow, setStatus);
  const savePartner = useAutosave<P>(savePartnerRow, setStatus);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const rateTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const defaultRate = Number(rate) >= 0 && Number(rate) <= 100 ? Number(rate) : 0;
  const rateOf = (pid: number | null) => {
    const p = partners.find((x) => x.id === pid);
    return p?.rate ?? defaultRate;
  };
  /** Commission is only counted when a partner is named and there is an amount. */
  const commissionOf = (r: Commission) => (r.partner_id && r.amount != null ? Math.round(r.amount * rateOf(r.partner_id)) / 100 : null);

  const editRow = (id: number, patch: Partial<Commission>) => {
    setRows((all) => all.map((r) => {
      if (r.id !== id) return r;
      const next = { ...r, ...patch };
      if (patch.paid === true && !next.paid_date) next.paid_date = arubaToday();
      if (patch.paid === false) next.paid_date = "";
      saveRow(next, "client" in patch || "amount" in patch || "viator_fee" in patch ? 600 : 0);
      return next;
    }));
  };
  const editPartner = (id: number, patch: Partial<P>) => {
    setPartners((all) => all.map((p) => {
      if (p.id !== id) return p;
      const next = { ...p, ...patch };
      savePartner(next);
      return next;
    }));
  };

  const run = async <T,>(fn: () => Promise<T>) => {
    setStatus("Saving…");
    try { const r = await fn(); setStatus("All changes saved"); return r; }
    catch (e) { setStatus(`Not saved: ${(e as Error).message}`); return undefined; }
  };

  const stats = (pid: number) => {
    const mine = rows.filter((r) => r.partner_id === pid);
    const earned = mine.reduce((s, r) => s + (commissionOf(r) ?? 0), 0);
    const paid = mine.filter((r) => r.paid).reduce((s, r) => s + (commissionOf(r) ?? 0), 0);
    return { clients: mine.length, earned, paid, owed: earned - paid };
  };
  const totalAmount = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  const totalCommission = rows.reduce((s, r) => s + (commissionOf(r) ?? 0), 0);
  const totalOwed = rows.filter((r) => !r.paid).reduce((s, r) => s + (commissionOf(r) ?? 0), 0);

  return (
    <div className="sh">
      <div className="adm-row sh-head">
        <h1>Partners &amp; commissions</h1>
        <span className={`sh-status${status.startsWith("Not") ? " bad" : ""}`} role="status">{status}</span>
      </div>

      <div className="sh-top">
        <label className="sh-rate">
          <span>Commission rate</span>
          <span>
            <input
              type="number" min={0} max={100} step={0.5} inputMode="decimal" value={rate}
              onChange={(e) => {
                const v = e.target.value;
                setRate(v);
                clearTimeout(rateTimer.current);
                rateTimer.current = setTimeout(() => run(() => saveCommissionRate(Number(v))), 600);
              }}
            />%
          </span>
        </label>
        <div className="sh-kpis">
          <div><b>{usd(totalCommission)}</b><span>Commission earned</span></div>
          <div><b>{usd(totalCommission - totalOwed)}</b><span>Paid to partners</span></div>
          <div className="owed"><b>{usd(totalOwed)}</b><span>Still owed</span></div>
        </div>
      </div>

      <nav className="adm-tabs" aria-label="Sheets">
        <a href="#" className={tab === "commissions" ? "on" : ""} onClick={(e) => { e.preventDefault(); setTab("commissions"); }}>Commissions ({rows.length})</a>
        <a href="#" className={tab === "partners" ? "on" : ""} onClick={(e) => { e.preventDefault(); setTab("partners"); }}>Partners ({partners.length})</a>
      </nav>

      {tab === "commissions" ? (
        <>
          <p className="sh-hint">
            Amount = what the client paid. For Viator bookings: the Viator Net Rate (already after Viator&apos;s fee).
            Commission is only counted when a partner is named. A partner with their own rate (Partners tab) uses that rate.
            Rows with a booking number come from the booking (choose the partner on the booking); open it to change them.
          </p>
          <div className="sh-wrap">
            <table className="sh-table">
              <thead>
                <tr>
                  <th>Booking date</th><th>Client name</th><th>Partner</th><th>Booked via</th><th>Service</th>
                  <th className="n">Amount (USD)</th><th className="n">Viator fee (USD)</th><th className="n hot">Commission (USD)</th>
                  <th>Paid to partner</th><th>Date paid</th><th aria-label="Delete" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = commissionOf(r);
                  return (
                    <tr key={r.id} className={r.paid ? "paid" : ""}>
                      {r.booking_id ? (
                        <>
                          <td className="sh-ro">
                            <Link href={`/admin/booking/${r.booking_id}`} title="Open the booking to change these">{r.booking_date ? new Date(`${r.booking_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"} <small>#{r.booking_id}</small></Link>
                          </td>
                          <td className="sh-ro">{r.client || "—"}</td>
                          <td className="sh-ro">{partnerLabel(partners.find((p) => p.id === r.partner_id) || { id: r.partner_id ?? 0, name: "", last_name: "", company: "", phone: "", email: "", rate: null })}</td>
                          <td className="sh-ro">{r.via}</td>
                          <td className="sh-ro">{r.service}</td>
                          <td className="sh-ro n">{r.amount != null ? usd(r.amount) : <Link href={`/admin/booking/${r.booking_id}`} className="sh-warn">add price</Link>}</td>
                          <td><input className="n" type="number" min={0} step={0.01} inputMode="decimal" value={r.viator_fee ?? ""} onChange={(e) => editRow(r.id, { viator_fee: toNum(e.target.value) })} aria-label="Viator fee" /></td>
                        </>
                      ) : (
                        <>
                      <td><input type="date" value={r.booking_date} onChange={(e) => editRow(r.id, { booking_date: e.target.value })} aria-label="Booking date" /></td>
                        <td><input value={r.client} onChange={(e) => editRow(r.id, { client: e.target.value })} aria-label="Client name" /></td>
                        <td>
                        <select value={r.partner_id ?? ""} onChange={(e) => editRow(r.id, { partner_id: Number(e.target.value) || null })} aria-label="Partner">
                          <option value="">—</option>
                          {partners.map((p) => <option key={p.id} value={p.id}>{partnerLabel(p)}</option>)}
                        </select>
                      </td>
                        <td>
                        <select value={r.via} onChange={(e) => editRow(r.id, { via: e.target.value })} aria-label="Booked via">
                          <option value="">—</option>
                          {[...new Set([...VIA, r.via].filter(Boolean))].map((v) => <option key={v}>{v}</option>)}
                        </select>
                      </td>
                        <td>
                        <select value={r.service} onChange={(e) => editRow(r.id, { service: e.target.value })} aria-label="Service">
                          <option value="">—</option>
                          {[...new Set([...ADMIN_SERVICES, r.service].filter(Boolean))].map((v) => <option key={v}>{v}</option>)}
                        </select>
                      </td>
                        <td><input className="n" type="number" min={0} step={0.01} inputMode="decimal" value={r.amount ?? ""} onChange={(e) => editRow(r.id, { amount: toNum(e.target.value) })} aria-label="Amount" /></td>
                        <td><input className="n" type="number" min={0} step={0.01} inputMode="decimal" value={r.viator_fee ?? ""} onChange={(e) => editRow(r.id, { viator_fee: toNum(e.target.value) })} aria-label="Viator fee" /></td>
                        </>
                      )}
                      <td className="n hot">{c != null ? usd(c) : ""}</td>
                      <td className="c"><input type="checkbox" checked={r.paid} onChange={(e) => editRow(r.id, { paid: e.target.checked })} aria-label="Paid to partner" /></td>
                      <td><input type="date" value={r.paid_date} onChange={(e) => editRow(r.id, { paid_date: e.target.value })} aria-label="Date paid" /></td>
                      <td>
                        {!r.booking_id && <button type="button" className="sh-del" aria-label="Delete row" title="Delete row" onClick={async () => {
                          if (!confirm("Delete this row?")) return;
                          await run(() => removeCommissionRow(r.id));
                          setRows((all) => all.filter((x) => x.id !== r.id));
                        }}>×</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total</td>
                  <td className="n">{usd(totalAmount)}</td><td />
                  <td className="n hot">{usd(totalCommission)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
          <button type="button" className="adm-btn primary" onClick={async () => {
            const row = await run(() => newCommissionRow());
            if (row) setRows((all) => [...all, { ...row, booking_date: arubaToday() }]);
            if (row) saveRow({ ...row, booking_date: arubaToday() }, 0);
          }}>+ Add client</button>
        </>
      ) : (
        <>
          <p className="sh-hint">
            Sign-ups from the website&apos;s &quot;Become a partner&quot; form land here. Leave <b>Own rate</b> empty to use the
            standard {defaultRate}%; fill it in to give one partner a different commission. <b>Settle</b> marks everything you owe a partner
            as paid today. <b>Copy link</b> gives the partner their own link to the website: guests who book through it, on the form or
            the WhatsApp button, are credited to them automatically. For Viator, email and WhatsApp chats, choose the partner on the booking.
          </p>
          <datalist id="sh-companies">{PARTNER_COMPANIES.map((c) => <option key={c} value={c} />)}</datalist>
          <div className="sh-wrap">
            <table className="sh-table">
              <thead>
                <tr>
                  <th>First name</th><th>Last name</th><th>Full name</th><th>Company name</th><th>Phone / WhatsApp</th><th>Email</th><th className="n">Own rate %</th>
                  <th className="n">Clients referred</th><th className="n">Commission earned</th><th className="n">Commission paid</th>
                  <th className="n hot">Commission owed</th><th>Settle</th><th>Partner link</th><th aria-label="Delete" />
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => {
                  const s = stats(p.id);
                  const wa = p.phone.replace(/\D/g, "");
                  return (
                    <tr key={p.id}>
                      <td><input value={p.name} onChange={(e) => editPartner(p.id, { name: e.target.value })} aria-label="First name" /></td>
                      <td><input value={p.last_name} onChange={(e) => editPartner(p.id, { last_name: e.target.value })} aria-label="Last name" /></td>
                      <td className="sh-ro">{fullName(p) || "—"}</td>
                      <td><input list="sh-companies" value={p.company} onChange={(e) => editPartner(p.id, { company: e.target.value })} aria-label="Company name" /></td>
                      <td className="sh-link">
                        <input type="tel" value={p.phone} onChange={(e) => editPartner(p.id, { phone: e.target.value })} aria-label="Phone" />
                        {wa.length >= 7 && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener" title="Open WhatsApp">↗</a>}
                      </td>
                      <td className="sh-link">
                        <input type="email" value={p.email} onChange={(e) => editPartner(p.id, { email: e.target.value })} aria-label="Email" />
                        {p.email.includes("@") && <a href={`mailto:${p.email}`} title="Write an email">↗</a>}
                      </td>
                      <td><input className="n" type="number" min={0} max={100} step={0.5} placeholder={`${defaultRate}`} value={p.rate ?? ""} onChange={(e) => editPartner(p.id, { rate: toNum(e.target.value) })} aria-label="Own rate" /></td>
                      <td className="n">{s.clients}</td>
                      <td className="n">{usd(s.earned)}</td>
                      <td className="n">{usd(s.paid)}</td>
                      <td className="n hot">{usd(s.owed)}</td>
                      <td>
                        <button type="button" className="adm-btn sh-settle" disabled={s.owed <= 0} onClick={async () => {
                          if (!confirm(`Mark ${usd(s.owed)} as paid to ${partnerLabel(p)} today?`)) return;
                          const res = await run(() => settlePartnerRow(p.id));
                          if (res) setRows((all) => all.map((r) => (r.partner_id === p.id && !r.paid && r.amount != null ? { ...r, paid: true, paid_date: res.today } : r)));
                        }}>{s.owed > 0 ? `Settle ${usd(s.owed)}` : "Settled"}</button>
                      </td>
                      <td>
                        <button type="button" className="adm-btn sh-copy" title={`${origin}/?partner=${p.id}`} onClick={() => {
                          navigator.clipboard?.writeText(`${origin}/?partner=${p.id}`).then(() => setStatus(`Link for ${partnerLabel(p)} copied`), () => prompt("Copy this link:", `${origin}/?partner=${p.id}`));
                        }}>Copy link</button>
                      </td>
                      <td>
                        <button type="button" className="sh-del" aria-label="Delete partner" title="Delete partner" onClick={async () => {
                          if (!confirm(`Delete ${partnerLabel(p)}? Their client rows stay, without a partner.`)) return;
                          await run(() => removePartnerRow(p.id));
                          setPartners((all) => all.filter((x) => x.id !== p.id));
                          setRows((all) => all.map((r) => (r.partner_id === p.id ? { ...r, partner_id: null } : r)));
                        }}>×</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button type="button" className="adm-btn primary" onClick={async () => {
            const p = await run(() => newPartnerRow());
            if (p) setPartners((all) => [...all, { id: p.id, name: "", last_name: "", company: "", phone: "", email: "", rate: null }]);
          }}>+ Add partner</button>
        </>
      )}
    </div>
  );
}
