"use client";

import { useEffect, useRef, useState } from "react";
import {
  AIRLINES, ALL_SERVICES, BUS_SERVICES, CONTACT, PLACES, TIMES, TOUR_STOPS,
  VEHICLE_CAPACITY, VEHICLE_OPTIONS, type VehicleName,
} from "@/lib/site";
import Dots from "./Dots";
import { PICK_VEHICLE_EVENT } from "./ReserveLink";
import { Card, Mail, WhatsAppSolid } from "./icons";
import { trackBooking } from "@/lib/ads";
import { suggestPrice } from "@/lib/booking-text";
import { currentPartner, rememberPartner } from "@/lib/referral";

const RED = "#E3262B";
const OFF = "rgba(255,255,255,0.15)";
const STEP_TITLES = ["Service & vehicle", "Date, time & pickup", "Your details & send", "Payment"];

type State = {
  step: 1 | 2 | 3 | 4;
  service: string; vehicle: string; date: string; time: string; pickup: string; drop: string; pax: string;
  name: string; notes: string; airline: string; flight: string; email: string; phone: string; stops: string[];
};

const INITIAL: State = {
  step: 1, service: "", vehicle: "", date: "", time: "", pickup: "", drop: "", pax: "",
  name: "", notes: "", airline: "", flight: "", email: "", phone: "", stops: [],
};

/** "7:30 PM" → "19:30" */
const to24h = (t: string) => {
  const m = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return t;
  const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};

const capacityOf = (v: string) => VEHICLE_CAPACITY[v as VehicleName] ?? 25;

export default function Booking() {
  const [st, setSt] = useState<State>(INITIAL);
  const [send, setSend] = useState<{ state: "idle" | "sending" | "sent" | "error"; id?: number; pay?: string; error?: string }>({ state: "idle" });
  // The booking's status for the payment step: the Pay button only shows once the owner has confirmed.
  const [payStatus, setPayStatus] = useState<{ status: string; price: number | null } | null>(null);
  const [company, setCompany] = useState(""); // spam trap, stays empty for people
  const formRef = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<State>) => {
    setSt((s) => ({ ...s, ...patch }));
    setSend((x) => (x.state === "sent" || x.state === "error" ? { state: "idle" } : x));
  };
  const bind = (k: keyof State) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    set({ [k]: e.target.value } as Partial<State>);

  const pickVehicle = (v: string) =>
    setSt((s) => {
      const keep =
        (v !== "Hyundai County" || BUS_SERVICES.includes(s.service)) &&
        !(v === "Chevrolet Suburban" && s.service === "Bar Hopping");
      const cap = capacityOf(v);
      const pax = s.pax && Number(s.pax) > cap ? String(cap) : s.pax;
      return { ...s, vehicle: v, service: keep ? s.service : "", pax };
    });

  // "Reserve this vehicle" links in the fleet section preselect a vehicle.
  useEffect(() => { rememberPartner(); }, []);
  useEffect(() => {
    const onPick = (e: Event) => pickVehicle((e as CustomEvent<string>).detail);
    window.addEventListener(PICK_VEHICLE_EVENT, onPick);
    return () => window.removeEventListener(PICK_VEHICLE_EVENT, onPick);
  }, []);

  const goStep = (n: number) => {
    if (n === 4) setSt((s) => ({ ...s, step: 4 })); // keeps the "sent" state: the payment step needs the reference
    else set({ step: Math.min(3, Math.max(1, n)) as State["step"] });
    setTimeout(() => {
      const f = formRef.current;
      if (!f) return;
      const r = f.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.6) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        f.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      }
    }, 30);
  };

  // On the payment step, check every 10 seconds whether the owner has confirmed the booking.
  useEffect(() => {
    if (st.step !== 4 || !send.id || !send.pay) return;
    const sig = send.pay.split("/").pop();
    let stop = false;
    const check = () =>
      fetch(`/api/bookings/status?id=${send.id}&sig=${sig}`, { cache: "no-store" })
        .then((r) => r.json()).then((d) => { if (!stop && d.status) setPayStatus({ status: d.status, price: d.price ?? null }); })
        .catch(() => undefined);
    check();
    const t = setInterval(() => { if (!document.hidden) check(); }, 10000);
    return () => { stop = true; clearInterval(t); };
  }, [st.step, send.id, send.pay]);

  // ---- Derived values ----
  const isBus = st.vehicle === "Hyundai County";
  const isSuv = st.vehicle === "Chevrolet Suburban";
  const isVan = st.vehicle === "Ford Transit";
  const max = isSuv ? 6 : isVan ? 10 : 25;
  const paxHint = isBus ? "Up to 25" : isSuv ? "Up to 6" : isVan ? "Up to 10" : "e.g. 4";
  const paxLabel = st.vehicle && !st.vehicle.includes("Not sure") ? `Passengers (max ${max})` : "Passengers";
  const services = isBus ? BUS_SERVICES : ALL_SERVICES.filter((x) => !(isSuv && x === "Bar Hopping"));
  const isPrivate = st.service === "Private Tour";
  const showActs = (isPrivate || st.service === "Premium Transportation") && (isSuv || isVan);
  const isAirport = st.service === "Airport Transfer";

  const need1: string[] = [], need2: string[] = [], need3: string[] = [];
  if (!st.service) need1.push("service");
  if (!st.vehicle) need1.push("vehicle");
  if (isPrivate && showActs && !st.stops.length) need1.push("at least one activity");
  if (!st.date) need2.push("date");
  if (!st.time) need2.push("time");
  if (!st.pickup.trim()) need2.push("pickup location");
  if (!st.pax) need2.push("passengers");
  else if (isBus && Number(st.pax) > 25) need2.push("max 25 passengers on the bus");
  else if (isSuv && Number(st.pax) > 6) need2.push("max 6 passengers in the Suburban — choose the Ford Transit or bus for bigger groups");
  else if (isVan && Number(st.pax) > 10) need2.push("max 10 passengers in the Ford Transit — choose the Hyundai County bus for bigger groups");
  else if (Number(st.pax) > 25) need2.push("max 25 passengers — message us for bigger groups");
  if (!st.name.trim()) need3.push("full name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.email.trim())) need3.push("a valid email");
  if (st.phone.replace(/[^0-9]/g, "").length < 7) need3.push("phone number");
  const missingAll = [...need1, ...need2, ...need3];
  const ready = missingAll.length === 0;
  const stepNeed = st.step === 1 ? need1 : st.step === 2 ? need2 : need3;

  const flight = [st.airline.trim(), st.flight.trim().toUpperCase()].filter(Boolean).join(" ");
  const summary: [string, string][] = [
    ["Service", st.service], ["Vehicle", st.vehicle], ["When", `${st.date} at ${st.time}`], ["Pickup", st.pickup],
  ];
  if (st.drop.trim()) summary.push(["Drop-off", st.drop]);
  if (isAirport && flight) summary.push(["Flight", flight]);
  if (showActs && st.stops.length) summary.push(["Activities", st.stops.join(", ")]);
  summary.push(["Passengers", st.pax]);
  // The price from the rates on this page (the same one the booking is saved with).
  const price = suggestPrice(st.service, st.vehicle, Number(st.pax) || 1);
  const priceText = price != null ? `$${price.toLocaleString("en-US")}` : "";
  summary.push(["Price", price != null ? `${priceText} USD${isAirport || st.service === "Premium Transportation" ? " · one way" : ""}` : "We'll send you the price"]);

  // The Advenza Bookings planner reads these lines (from the email or a pasted WhatsApp message),
  // so keep the "• Label: value" format and give the time in 24-hour form first.
  const unsureVehicle = st.vehicle.startsWith("Not sure");
  const lines = [
    "Hello Advenza! I would like to book:", "",
    `• Service: ${st.service}`,
    ...(unsureVehicle ? [] : [`• Vehicle: ${st.vehicle}`]),
    `• Date: ${st.date} at ${to24h(st.time)} (${st.time})`,
    `• Pickup: ${st.pickup}`,
  ];
  if (st.drop.trim()) lines.push(`• Drop-off: ${st.drop}`);
  if (isAirport && flight) lines.push(`• Flight: ${flight}`);
  if (showActs && st.stops.length) lines.push(`• Activities: ${st.stops.join(", ")}`);
  if (price != null) lines.push(`• Price: ${priceText}`);
  lines.push(`• Passengers: ${st.pax}`, `• Name: ${st.name}`, `• Email: ${st.email.trim()}`, `• Phone: ${st.phone.trim()}`);
  const notes = [unsureVehicle ? "Not sure which vehicle — please recommend one" : "", st.notes.trim()].filter(Boolean).join(". ");
  if (notes) lines.push(`• Notes: ${notes}`);
  const message = lines.join("\n");
  const waLink = `${CONTACT.whatsapp}?text=${encodeURIComponent(message)}`;

  // Saves the booking so it shows up in the admin panel.
  const payload = (source: "website" | "whatsapp") => JSON.stringify({
    service: st.service, vehicle: st.vehicle, date: st.date, time: to24h(st.time), pickup: st.pickup.trim(),
    dropoff: st.drop.trim(), pax: Number(st.pax), airline: isAirport ? st.airline : "", flight: isAirport ? st.flight : "",
    activities: showActs ? st.stops.join(", ") : "", name: st.name, email: st.email, phone: st.phone, notes, company, source,
    partner: currentPartner(),
  });
  const submit = async () => {
    // Already saved when the guest tapped "Send on WhatsApp" with these same details: don't save it twice.
    if (waSaved.current && waSaved.current.message === message) {
      const saved = await waSaved.current.id;
      if (saved) { setSend({ state: "sent", ...saved }); goStep(4); return; }
    }
    setSend({ state: "sending" });
    try {
      const res = await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload("website") });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "We couldn't send your booking just now. Please send it on WhatsApp.");
      setSend({ state: "sent", id: data.id, pay: data.pay });
      trackBooking(data.id);
      goStep(4);
    } catch (e) {
      setSend({ state: "error", error: e instanceof Error ? e.message : String(e) });
    }
  };
  // "Send on WhatsApp": save the booking in the booking system first (under a second), then open
  // WhatsApp with the booking's reference number in the message, so the owner can match the chat.
  const waSaved = useRef<{ message: string; id: Promise<{ id: number; pay?: string } | undefined> } | null>(null);
  const sendWhatsApp = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (send.state === "sending") return;
    const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    // Computers: open the new tab now (browsers only allow that straight after a click) and fill it in once saved.
    const win = phone ? null : window.open("", "_blank");
    setSend({ state: "sending" });
    if (waSaved.current?.message !== message) {
      const id = fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload("whatsapp"), keepalive: true })
        .then((r) => r.json()).then((d) => (d.ok ? { id: d.id as number, pay: d.pay as string | undefined } : undefined)).catch(() => undefined);
      waSaved.current = { message, id };
    }
    const saved = await Promise.race([waSaved.current!.id, new Promise<undefined>((r) => setTimeout(() => r(undefined), 6000))]);
    const id = saved?.id;
    const payLine = saved?.pay ? `\n• My payment page: ${window.location.origin}${saved.pay}` : "";
    const text = encodeURIComponent(id ? `${message}\n• Reference: #${id}${payLine}` : message);
    const number = CONTACT.whatsapp.replace(/\D/g, "");
    const web = `https://wa.me/${number}?text=${text}`;
    setSend(saved ? { state: "sent", ...saved } : { state: "idle" });
    if (id) { trackBooking(id); goStep(4); }
    if (win) { win.location.href = web; return; }
    if (!phone) { window.location.href = web; return; }
    // Phones: open the WhatsApp app directly; if it doesn't open (not installed), use the web link.
    const t = setTimeout(() => { if (!document.hidden) window.location.href = web; }, 1500);
    document.addEventListener("visibilitychange", () => clearTimeout(t), { once: true });
    window.location.href = `whatsapp://send?phone=${number}&text=${text}`;
  };

  const onPax = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === "") return set({ pax: "" });
    let n = Math.floor(Number(raw));
    if (!(n >= 1)) n = 1;
    if (n > max) n = max;
    set({ pax: String(n) });
  };

  const NextButton = () =>
    stepNeed.length ? (
      <>
        <p className="missing">Still needed: <span>{stepNeed.join(", ")}</span></p>
        <button type="button" className="btn btn-disabled" disabled>Next step →</button>
      </>
    ) : (
      <button type="button" className="btn btn-red" style={{ boxShadow: "0 0 30px rgba(227,38,43,0.4)" }} onClick={() => goStep(st.step + 1)}>
        Next step →
      </button>
    );
  const BackButton = () => (
    <button type="button" className="btn btn-back" onClick={() => goStep(st.step - 1)}>← Back</button>
  );

  return (
    <section id="booking" aria-label="Book your ride" className="booking sec-line">
      <Dots x="16%" y="80%" />
      <div className="container">
        <div className="booking-intro">
          <div className="eyebrow" data-fx="up">Book your ride</div>
          <h2 className="h2">
            <span data-fx="fill">book in</span>
            <span data-fx="fill" className="red">60 seconds</span>
          </h2>
          <p className="lead" data-fx="up" style={{ maxWidth: 360 }}>
            Fill in your details and send your request here or on WhatsApp. Requests land in our booking system
            instantly, and we confirm your ride and price personally.
          </p>
          <div className="steps">
            <div className="steps-rail" aria-hidden="true">
              <div style={{ transform: `scaleY(${(st.step - 1) / 3})` }} />
            </div>
            <ol>
              {["Choose your service and vehicle", "Add date, time, pickup and flight", "Send your request — we confirm fast", "Pay securely online"].map((label, i) => {
                const k = i + 1;
                return (
                  <li key={k} style={{ color: k === st.step ? "#fff" : k < st.step ? "#d6d6d6" : "#8a8a8a" }}>
                    <span style={{ background: k <= st.step ? RED : "#0a0a0a", boxShadow: k === st.step ? "0 0 16px rgba(227,38,43,0.6)" : "none" }}>{k}</span>
                    {label}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <form ref={formRef} id="booking-form" className="form" aria-label="Booking request" data-fx="up" onSubmit={(e) => e.preventDefault()}>
          <div className="form-head">
            <div>
              <div className="form-step">Step {st.step} of 4</div>
              <div className="form-title">{STEP_TITLES[st.step - 1]}</div>
            </div>
            <div className="progress" aria-hidden="true">
              {[1, 2, 3, 4].map((k) => <span key={k} style={{ background: st.step >= k ? RED : OFF }} />)}
            </div>
          </div>

          <datalist id="aruba-airlines">{AIRLINES.map((a) => <option key={a} value={a} />)}</datalist>
          <datalist id="aruba-places">{PLACES.map((p) => <option key={p} value={p} />)}</datalist>

          {st.step === 1 && (
            <div className="stack">
              <fieldset>
                <legend>Service</legend>
                <div className="chips">
                  {services.map((s) => (
                    <button key={s} type="button" className="chip" aria-pressed={st.service === s} onClick={() => set({ service: s })}>
                      {st.service === s ? `✓ ${s}` : s}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>Vehicle</legend>
                <div className="chips">
                  {VEHICLE_OPTIONS.map((v) => (
                    <button key={v} type="button" className="chip" aria-pressed={st.vehicle === v} onClick={() => pickVehicle(v)}>
                      {st.vehicle === v ? `✓ ${v}` : v}
                    </button>
                  ))}
                </div>
                {isBus && (
                  <p className="note">
                    The Hyundai County bus is available for{" "}
                    <strong>Airport Transfer, Island Tour, Bar Hopping and the Pariba Experience</strong>. Up to 25 passengers.
                  </p>
                )}
              </fieldset>
              {showActs && (
                <div className="stack" style={{ gap: 10 }}>
                  <label className="field">
                    {isPrivate ? "Activities — choose one or more" : "Where to? Choose one or more places (optional)"}
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && !st.stops.includes(val)) set({ stops: [...st.stops, val] });
                      }}
                    >
                      <option value="">Choose an activity or place…</option>
                      {TOUR_STOPS.map((g) => (
                        <optgroup key={g.title} label={g.title}>
                          {g.items.map((it) => <option key={it} value={it}>{it}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <span className="hint">Pick from the list to add each place. All stops are on paved roads — no off-roading.</span>
                  <div className="chips" style={{ gap: 8 }}>
                    {st.stops.map((s) => (
                      <button key={s} type="button" className="stop" aria-label={`Remove ${s}`} onClick={() => set({ stops: st.stops.filter((x) => x !== s) })}>
                        {s} <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="form-foot">
                <span />
                <div className="form-foot-right"><NextButton /></div>
              </div>
            </div>
          )}

          {st.step === 2 && (
            <div className="stack">
              <div className="fields">
                <label className="field">Date<input type="date" value={st.date} onChange={bind("date")} /></label>
                <label className="field">
                  Time — any hour, 24/7
                  <select value={st.time} onChange={bind("time")}>
                    <option value="">Select a time…</option>
                    {TIMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </label>
                <label className="field">
                  Pickup — hotel, condo or airport
                  <input type="text" list="aruba-places" autoComplete="off" placeholder="Start typing your hotel or condo…" value={st.pickup} onChange={bind("pickup")} />
                </label>
                <label className="field">
                  Drop-off — hotel, condo or airport (optional)
                  <input type="text" list="aruba-places" autoComplete="off" placeholder="Hotel, condo, airport or address" value={st.drop} onChange={bind("drop")} />
                </label>
                <label className="field">
                  {paxLabel}
                  <input type="number" min={1} max={max} placeholder={paxHint} value={st.pax} onChange={onPax} />
                </label>
                {isAirport && (
                  <>
                    <label className="field">
                      Airline
                      <input type="text" list="aruba-airlines" autoComplete="off" placeholder="Start typing your airline…" value={st.airline} onChange={bind("airline")} />
                    </label>
                    <label className="field">
                      Flight number
                      <input type="text" autoComplete="off" placeholder="e.g. AA 1234" value={st.flight} onChange={bind("flight")} style={{ textTransform: "uppercase" }} />
                    </label>
                    <p className="hint" style={{ gridColumn: "1 / -1", margin: "-6px 0 0", color: "#bdbdbd" }}>
                      Add your flight so we can plan your pickup around your arrival time.
                    </p>
                  </>
                )}
              </div>
              <div className="form-foot">
                <BackButton />
                <div className="form-foot-right"><NextButton /></div>
              </div>
            </div>
          )}

          {st.step === 3 && (
            <div className="stack">
              <div className="summary">
                <div className="summary-head">
                  <span>Your ride</span>
                  <button type="button" onClick={() => goStep(1)}>Edit</button>
                </div>
                {summary.map(([k, v]) => (
                  <div key={k} className="summary-row"><span>{k}</span><span>{v}</span></div>
                ))}
              </div>
              <div className="fields">
                <label className="field">Full name<input type="text" placeholder="Full name" value={st.name} onChange={bind("name")} /></label>
                <label className="field">Email<input type="email" autoComplete="email" placeholder="you@example.com" value={st.email} onChange={bind("email")} /></label>
                <label className="field">Phone / WhatsApp number<input type="tel" autoComplete="tel" placeholder="+1 555 123 4567" value={st.phone} onChange={bind("phone")} /></label>
                <label className="field full">
                  Notes (optional)
                  <textarea placeholder="Luggage, child seats, special requests…" value={st.notes} onChange={bind("notes")} />
                </label>
                <label className="trap" aria-hidden="true">
                  Company<input type="text" tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
                </label>
              </div>
              <div className="form-foot" style={{ paddingTop: 6 }}>
                <div style={{ marginTop: 18 }}><BackButton /></div>
                <div className="form-foot-right" style={{ gap: "0 18px" }}>
                  {send.state === "sent" ? (
                    <div className="sent" role="status">
                      <strong>✓ Booking request received{send.id ? ` — reference #${send.id}` : ""}</strong>
                      <span>We&apos;ll confirm your ride and price personally by WhatsApp or email.</span>
                      <button type="button" className="btn btn-red pay-btn" onClick={() => goStep(4)}>
                        <Card size={18} color="#fff" />Next: payment →
                      </button>
                    </div>
                  ) : ready ? (
                    <>
                      <p className="ok" style={{ marginTop: 18 }}>✓ All set — send your booking request, or send it on WhatsApp.</p>
                      <button type="button" className="btn btn-red" style={{ marginTop: 18 }} disabled={send.state === "sending"} onClick={submit}>
                        <Mail />{send.state === "sending" ? "Sending…" : "Send booking request"}
                      </button>
                      <a href={waLink} target="_blank" rel="noopener" className="btn btn-ghost" style={{ marginTop: 18, fontWeight: 700 }} onClick={sendWhatsApp}>
                        <WhatsAppSolid />{send.state === "sending" ? "Opening WhatsApp…" : "Send on WhatsApp"}
                      </a>
                      {send.state === "error" && <p className="send-error" role="alert">{send.error}</p>}
                    </>
                  ) : (
                    <>
                      <p className="missing" style={{ marginTop: 18 }}>Still needed: <span>{missingAll.join(", ")}</span></p>
                      <button type="button" className="btn btn-disabled" disabled style={{ marginTop: 18 }}>Send booking on WhatsApp</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {st.step === 4 && (
            <div className="stack">
              <div className="sent" role="status">
                <strong>✓ Booking request received{send.id ? ` — reference #${send.id}` : ""}</strong>
                <span>We&apos;ll confirm your ride personally by WhatsApp or email.</span>
              </div>
              <div className="summary">
                <div className="summary-head"><span>Your booking</span></div>
                <div className="summary-row"><span>Ride</span><span>{st.service}{st.vehicle ? ` · ${st.vehicle}` : ""}</span></div>
                <div className="summary-row"><span>When</span><span>{st.date} at {st.time}</span></div>
                <div className="summary-row"><span>Passengers</span><span>{st.pax}</span></div>
                {send.id ? <div className="summary-row"><span>Reference</span><span>#{send.id}</span></div> : null}
                <div className="summary-row pay-total">
                  <span>Amount</span>
                  <span>{price != null ? `${priceText} USD${isAirport || st.service === "Premium Transportation" ? " · one way" : ""}` : "We'll send you the price"}</span>
                </div>
              </div>
              <div className="pay-box">
                {payStatus && (payStatus.status === "confirmed" || payStatus.status === "completed") ? (
                  <>
                    <p className="ok" style={{ margin: 0 }}>✓ Your ride is confirmed. You can pay now.</p>
                    <a href={CONTACT.pay} target="_blank" rel="noopener" className="btn btn-red pay-btn" style={{ boxShadow: "0 0 30px rgba(227,38,43,0.4)" }}>
                      <Card size={18} color="#fff" />Pay online{payStatus.price != null ? ` · $${payStatus.price.toLocaleString("en-US")}` : price != null ? ` · ${priceText}` : ""}
                    </a>
                    <p className="pay-note">Secure online payment. Opens in a new tab.{send.id ? ` Add reference #${send.id} with your payment.` : ""}</p>
                  </>
                ) : payStatus?.status === "cancelled" ? (
                  <p className="send-error" style={{ margin: 0 }}>This booking was cancelled. Message us on WhatsApp with any questions.</p>
                ) : (
                  <div className="pay-wait">
                    <strong>Waiting for confirmation</strong>
                    <span>We&apos;re checking your ride. The Pay button appears here as soon as we confirm it.</span>
                  </div>
                )}
                {send.pay && (
                  <p className="pay-note">
                    No need to wait here: keep <a href={send.pay} target="_blank" rel="noopener">your payment page</a> and pay there once we confirm.
                  </p>
                )}
              </div>
              <div className="form-foot">
                <button type="button" className="btn btn-back" onClick={() => { setSt(INITIAL); setSend({ state: "idle" }); setPayStatus(null); waSaved.current = null; goStep(1); }}>
                  Book another ride
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
