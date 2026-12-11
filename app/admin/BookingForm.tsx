"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_SERVICES, FLEET, minutes, niceTime, parseBookingMessage, seatsOf, shortVehicle, suggestPrice, vehicleForGroup } from "@/lib/booking-text";
import { quickAddFromMessage, saveBooking } from "./actions";

export type FormBooking = {
  id?: number; status: string; source: string; price: string; service: string; vehicle: string; date: string; time: string;
  pickup: string; dropoff: string; pax: string; airline: string; flight: string; activities: string; name: string;
  email: string; phone: string; notes: string; partner_id?: string;
};

type Other = { id: number; vehicle: string; date: string; time: string; name: string; status: string };

const STATUS_OPTS = [["confirmed", "Confirmed"], ["new", "New"], ["completed", "Completed"], ["cancelled", "Cancelled"]];

export default function BookingForm({
  initial, others, sources, partners = [], ai = false,
}: {
  initial: FormBooking; others: Other[]; sources: { key: string; label: string }[];
  partners?: { id: number; label: string }[]; ai?: boolean;
}) {
  const [state, action, pending] = useActionState(saveBooking, undefined);
  const [quick, quickAction, quickPending] = useActionState(quickAddFromMessage, undefined);
  const [f, setF] = useState<FormBooking>(initial);
  const [paste, setPaste] = useState("");
  const [pasteMsg, setPasteMsg] = useState("");
  const set = (k: keyof FormBooking) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  // The price follows the website rates as the service, vehicle or group size changes, until the owner types their own.
  const auto = useRef(initial.price === "" ? "" : null); // the last price filled in automatically; null = typed by hand
  useEffect(() => {
    const s = suggestPrice(f.service, f.vehicle, Number(f.pax) || 1);
    setF((x) => {
      if (auto.current === null && x.price !== "") return x; // the owner's own price stays
      if (auto.current !== null && x.price !== auto.current && x.price !== "") { auto.current = null; return x; }
      const next = s != null ? String(s) : "";
      auto.current = next;
      return next === x.price ? x : { ...x, price: next };
    });
  }, [f.service, f.vehicle, f.pax]);

  // When the message has no date, the server fills the form instead of saving.
  useEffect(() => {
    if (!quick?.fill) return;
    setF((x) => ({ ...x, ...quick.fill, source: "whatsapp", status: "new" }));
  }, [quick]);

  const fill = () => {
    const p = parseBookingMessage(paste);
    const n = Object.keys(p).length;
    if (!n) { setPasteMsg("No booking details found in that message. Fill the form in by hand."); return; }
    setF((x) => {
      const next = { ...x, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) } as FormBooking;
      if (!p.vehicle && p.pax) next.vehicle = vehicleForGroup(Number(p.pax));
      if (paste.includes("Hello Advenza")) next.source = x.id ? x.source : "whatsapp";
      return next;
    });
    setPasteMsg(`Filled in ${n} field${n === 1 ? "" : "s"}. Check them, then save.`);
  };

  // Same warnings as the planner: another ride for this vehicle within 3 hours, or too many passengers.
  const warnings = useMemo(() => {
    const w: string[] = [];
    const t = minutes(f.time);
    const clash = others.find((o) => o.id !== f.id && o.status !== "cancelled" && o.vehicle === f.vehicle && o.date === f.date &&
      t != null && minutes(o.time) != null && Math.abs(minutes(o.time)! - t) < 180);
    if (clash) w.push(`The ${shortVehicle(f.vehicle)} already has a ride at ${niceTime(clash.time)} that day (${clash.name || "no name"}, #${clash.id}).`);
    const seats = seatsOf(f.vehicle);
    if (seats && Number(f.pax) > seats) w.push(`The ${shortVehicle(f.vehicle)} takes up to ${seats} passengers.`);
    return w;
  }, [f, others]);

  const field = (label: string, k: keyof FormBooking, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      {label}
      <input name={k} value={f[k] ?? ""} onChange={set(k)} {...props} />
    </label>
  );

  return (
    <form action={action} className="adm-form">
      {f.id ? <input type="hidden" name="id" value={f.id} /> : null}

      {!f.id && (
        <section className="adm-paste">
          <label className="field">
            Paste a WhatsApp chat or message
            <textarea name="message" value={paste} onChange={(e) => setPaste(e.target.value)} rows={5}
              placeholder={ai
                ? "Paste the guest's WhatsApp messages, any language, e.g.\nHi! We need a ride from the airport to the Hilton on Dec 24, landing 3:15pm on JetBlue B6 1234, 4 people. Maria"
                : "Paste a WhatsApp or email booking from the website, e.g.\n• Service: Airport Transfer\n• Date: 2026-12-24 at 19:30 (7:30 PM) …"} />
          </label>
          <div className="adm-row">
            <button type="submit" className="adm-btn primary" formAction={quickAction} formNoValidate
              disabled={quickPending || !paste.trim()}>
              {quickPending ? "Reading the message…" : "Save booking from message"}
            </button>
            <button type="button" className="adm-btn" onClick={fill}>Fill in the form only</button>
            {pasteMsg && <span className="adm-hint">{pasteMsg}</span>}
          </div>
          {quick?.error && <p className="adm-error-inline" role="alert">{quick.error}</p>}
          <p className="adm-hint">
            Save booking from message reads the chat (date, time, flight, hotel, people, name, phone) and saves the booking
            straight away, marked New. Check it when it opens.
          </p>
        </section>
      )}

      <div className="fields">
        <label className="field">
          Service
          <input name="service" list="adm-services" value={f.service} onChange={set("service")} required />
        </label>
        <datalist id="adm-services">{ADMIN_SERVICES.map((s) => <option key={s} value={s} />)}</datalist>
        <label className="field">
          Vehicle
          <select name="vehicle" value={f.vehicle} onChange={set("vehicle")}>
            {FLEET.map((v) => <option key={v.name} value={v.name}>{v.name} (up to {v.seats})</option>)}
            {f.vehicle && !FLEET.some((v) => v.name === f.vehicle) && <option value={f.vehicle}>{f.vehicle}</option>}
          </select>
        </label>
        {field("Date", "date", { type: "date", required: true })}
        {field("Time", "time", { type: "time", required: true })}
        {field("Passengers", "pax", { type: "number", min: 1, max: 99, required: true })}
        {field("Price (USD)", "price", { inputMode: "decimal", placeholder: "e.g. 135" })}
        {field("Pickup", "pickup", { placeholder: "Hotel, condo, airport or address" })}
        {field("Drop-off", "dropoff", { placeholder: "Optional" })}
        {field("Airline", "airline", { placeholder: "Optional" })}
        {field("Flight number", "flight", { placeholder: "e.g. AA 1234" })}
        {field("Customer name", "name")}
        {field("Phone / WhatsApp", "phone", { type: "tel" })}
        {field("Email", "email", { type: "email" })}
        <label className="field">
          Status
          <select name="status" value={f.status} onChange={set("status")}>
            {STATUS_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="field">
          Booked via
          <select name="source" value={f.source} onChange={set("source")}>
            {sources.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label className="field">
          Partner (who sent this guest)
          <select name="partner_id" value={f.partner_id || ""} onChange={set("partner_id")}>
            <option value="">No partner</option>
            {partners.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {f.partner_id && !f.price && <span className="adm-error-inline">Add the price so the partner&apos;s commission can be worked out.</span>}
        </label>
        <label className="field full">
          Activities / stops
          <input name="activities" value={f.activities} onChange={set("activities")} placeholder="Optional" />
        </label>
        <label className="field full">
          Notes
          <textarea name="notes" value={f.notes} onChange={set("notes")} rows={3} placeholder="Luggage, child seats, special requests…" />
        </label>
      </div>

      {warnings.length > 0 && <p className="adm-note" role="status">Heads up: {warnings.join(" ")}</p>}
      {state?.error && <p className="adm-error" role="alert">{state.error}</p>}

      <div className="adm-row adm-form-foot">
        <Link href={f.id ? `/admin?view=calendar&day=${initial.date}&open=${f.id}` : "/admin?view=calendar"} className="adm-btn">Cancel</Link>
        <button type="submit" className="btn btn-red" disabled={pending}>{pending ? "Saving…" : "Save booking"}</button>
      </div>
    </form>
  );
}
