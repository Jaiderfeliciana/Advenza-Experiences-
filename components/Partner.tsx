"use client";

import { useState } from "react";
import { CONTACT } from "@/lib/site";
import Dots from "./Dots";

type Send = { state: "idle" | "sending" | "sent" | "error"; error?: string };

export default function Partner() {
  const [f, setF] = useState({ name: "", company: "", phone: "", email: "" });
  const [website, setWebsite] = useState(""); // spam trap, stays empty for people
  const [send, setSend] = useState<Send>({ state: "idle" });
  const bind = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const need = [
    !f.name.trim() && "full name",
    !f.company.trim() && "company name",
    f.phone.replace(/\D/g, "").length < 7 && "phone number",
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) && "a valid email",
  ].filter(Boolean) as string[];

  const waText = `Hi Advenza! I'd like to become a partner.\n• Name: ${f.name}\n• Company: ${f.company}\n• Phone: ${f.phone}\n• Email: ${f.email}`;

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
                <label className="field">Full name<input type="text" autoComplete="name" placeholder="Full name" value={f.name} onChange={bind("name")} /></label>
                <label className="field">Company name<input type="text" autoComplete="organization" placeholder="Start typing your company…" value={f.company} onChange={bind("company")} /></label>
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
