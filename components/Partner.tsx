"use client";

import { useId, useRef, useState } from "react";
import { CONTACT, PARTNER_COMPANIES } from "@/lib/site";
import Dots from "./Dots";

/** Type-to-search company picker: choose a hotel or resort from the list, or keep your own company name. */
function CompanyPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const q = value.trim().toLowerCase();
  const matches = PARTNER_COMPANIES.filter((c) => !q || c.toLowerCase().includes(q)).slice(0, 40);
  const exact = PARTNER_COMPANIES.some((c) => c.toLowerCase() === q);
  const options = [...matches, ...(q && !exact ? [`__own__`] : [])];

  const pick = (i: number) => {
    const o = options[i];
    if (o && o !== "__own__") onChange(o);
    setOpen(false);
  };

  return (
    <div
      className="picker"
      ref={box}
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}
    >
      <input
        type="text"
        role="combobox"
        aria-labelledby="partner-company"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options.length ? `${listId}-${hi}` : undefined}
        autoComplete="off"
        placeholder="Start typing your company…"
        value={value}
        onFocus={() => { setOpen(true); setHi(0); }}
        onClick={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, options.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && open) { e.preventDefault(); pick(hi); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <button type="button" className="picker-arrow" tabIndex={-1} aria-label="Show companies" onClick={() => setOpen((o) => !o)}>▾</button>
      {open && options.length > 0 && (
        <ul id={listId} role="listbox" className="picker-list">
          {options.map((o, i) => (
            <li
              key={o}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === hi}
              tabIndex={-1}
              onMouseEnter={() => setHi(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
            >
              {o === "__own__" ? <>Use “<b>{value.trim()}</b>” <span>my company isn&apos;t listed</span></> : o}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Send = { state: "idle" | "sending" | "sent" | "error"; error?: string };

export default function Partner() {
  const [f, setF] = useState({ name: "", last_name: "", company: "", phone: "", email: "" });
  const [website, setWebsite] = useState(""); // spam trap, stays empty for people
  const [send, setSend] = useState<Send>({ state: "idle" });
  const bind = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const need = [
    !f.name.trim() && "first name",
    !f.last_name.trim() && "last name",
    !f.company.trim() && "company name",
    f.phone.replace(/\D/g, "").length < 7 && "phone number",
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) && "a valid email",
  ].filter(Boolean) as string[];

  const waText = `Hi Advenza! I'd like to become a partner.\n• Name: ${f.name} ${f.last_name}\n• Company: ${f.company}\n• Phone: ${f.phone}\n• Email: ${f.email}`;

  async function submit() {
    setSend({ state: "sending" });
    try {
      const res = await fetch("/api/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please send it on WhatsApp.");
      setSend({ state: "sent" });
    } catch (e) {
      setSend({ state: "error", error: (e as Error).message });
    }
  }

  return (
    <section id="partner" aria-label="Become a partner" className="partner sec-line">
      <Dots x="70%" y="20%" />
      <div className="container">
        <div className="partner-intro">
          <div className="eyebrow" data-fx="up">Partner program</div>
          <h2 className="h2">
            <span data-fx="fill">become</span>
            <span data-fx="fill">a</span>
            <span data-fx="fill" className="red">partner</span>
          </h2>
          <p className="lead" data-fx="up" style={{ maxWidth: 420 }}>
            Any business or person in Aruba&apos;s tourism industry can join — hotels and resorts, vacation rentals,
            car rental and taxi companies, tour operators, boats and water sports, restaurants, beach clubs, travel
            agencies and more. Send your guests to Advenza and earn 15% of what they pay, paid every month by bank
            transfer. Leave your details and we&apos;ll get in touch.
          </p>
        </div>

        <form className="form" aria-label="Partner sign-up" data-fx="up" onSubmit={(e) => e.preventDefault()}>
          {send.state === "sent" ? (
            <div className="stack" role="status">
              <div className="form-step">Thank you</div>
              <div className="form-title">We got your details, {f.name.split(" ")[0]}.</div>
              <p className="lead">We&apos;ll contact you soon on {f.phone} or {f.email} to set up your partnership.</p>
            </div>
          ) : (
            <div className="stack">
              <div className="form-step">Your details</div>
              <div className="fields">
                <label className="field">First name<input type="text" autoComplete="given-name" placeholder="First name" value={f.name} onChange={bind("name")} /></label>
                <label className="field">Last name<input type="text" autoComplete="family-name" placeholder="Last name" value={f.last_name} onChange={bind("last_name")} /></label>
                <div className="field"><span id="partner-company">Company name</span><CompanyPicker value={f.company} onChange={(company) => setF((x) => ({ ...x, company }))} /></div>
                <label className="field">Phone / WhatsApp number<input type="tel" autoComplete="tel" placeholder="+297 …" value={f.phone} onChange={bind("phone")} /></label>
                <label className="field">Email<input type="email" autoComplete="email" placeholder="you@example.com" value={f.email} onChange={bind("email")} /></label>
                <label className="trap" aria-hidden="true">
                  Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </label>
              </div>
              <div className="form-foot">
                {need.length ? (
                  <p className="missing" style={{ marginLeft: "auto" }}>Still needed: <span>{need.join(", ")}</span></p>
                ) : (
                  <div className="form-foot-right" style={{ marginLeft: "auto" }}>
                    <a
                      href={`${CONTACT.whatsapp}?text=${encodeURIComponent(waText)}`}
                      target="_blank"
                      rel="noopener"
                      className="btn btn-ghost"
                    >
                      Send on WhatsApp
                    </a>
                    <button type="button" className="btn btn-red" disabled={send.state === "sending"} onClick={submit}>
                      {send.state === "sending" ? "Sending…" : "Become a partner →"}
                    </button>
                  </div>
                )}
                {send.state === "error" && <p className="send-error" role="alert" style={{ width: "100%" }}>{send.error}</p>}
              </div>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
