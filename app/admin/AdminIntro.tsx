"use client";

import { useLayoutEffect, useRef } from "react";
import logoImg from "@/assets/images/logo.png";

// The panel's opening: the logo appears on a dark screen, flies to its place in the header and a circle opens from
// there to show the panel; then the cards rise in one by one and the numbers count up.
// The full opening plays once per browser session (and after signing in); every page still gets the cards and counting.
const KEY = "advenzaIntro";
const CARDS = [
  ".adm-stat", ".adm-rev-item", ".rv-kpis > div", ".sh-kpis > div", ".sh-rate", ".adm-quickpaste", ".adm-toolbar",
  ".rv-card", ".adm-cal", ".adm-dayview", ".adm-day", ".adm-card", ".sh-wrap", ".adm-note",
].join(",");
const NUMBERS = ".adm-stat b, .adm-rev-item b, .rv-kpis b, .sh-kpis b";

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = (t: number) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts a number like "$3,820.00" or "35" up from zero, then puts the exact text back. */
function countUp(el: Element, ms: number) {
  const node = el.childNodes.length === 1 ? el.firstChild : null;
  if (!node || node.nodeType !== Node.TEXT_NODE) return;
  const text = node.nodeValue || "";
  const m = text.match(/^(\D*)([\d,]+(?:\.(\d+))?)(.*)$/);
  if (!m) return;
  const target = Number(m[2].replace(/,/g, ""));
  if (!(target > 0)) return;
  const decimals = m[3]?.length || 0;
  const commas = m[2].includes(",") || target >= 1000;
  const fmt = (n: number) => commas
    ? n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : n.toFixed(decimals);
  const start = performance.now();
  let shown = `${m[1]}${fmt(0)}${m[4]}`;
  const step = (now: number) => {
    if (node.nodeValue !== shown) return; // the page updated the number meanwhile: leave the new one
    const t = (now - start) / ms;
    shown = t >= 1 ? text : `${m[1]}${fmt(target * easeOut(t))}${m[4]}`;
    node.nodeValue = shown;
    if (t < 1) requestAnimationFrame(step);
  };
  node.nodeValue = shown;
  requestAnimationFrame(step);
}

function enter() {
  const main = document.querySelector(".adm-main");
  if (!main) return;
  main.querySelectorAll<HTMLElement>(CARDS).forEach((el, i) => el.style.setProperty("--i", String(Math.min(i, 14))));
  main.classList.remove("adm-enter");
  void (main as HTMLElement).offsetWidth; // restart the animation
  main.classList.add("adm-enter");
  main.querySelectorAll(NUMBERS).forEach((el) => countUp(el, 1100));
}

export default function AdminIntro() {
  const layer = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const html = document.documentElement;
    let first = false;
    try { first = !sessionStorage.getItem(KEY); } catch { /* storage blocked: just enter */ }
    if (!first || reduced()) {
      html.classList.remove("adm-intro");
      if (!reduced()) enter();
      return;
    }
    html.classList.add("adm-intro");
    try { sessionStorage.setItem(KEY, "1"); } catch { /* ignore */ }

    const L = layer.current!, G = logo.current!, LN = line.current!, W = word.current!, R = ring.current!;
    const vw = window.innerWidth, vh = window.innerHeight;
    const big = Math.min(2.4, (vw * 0.5) / 96);
    const target = document.querySelector(".adm-top .logo")?.getBoundingClientRect();
    const tx = target ? target.left + target.width / 2 : vw / 2;
    const ty = target ? target.top + target.height / 2 : vh / 2;
    const maxR = Math.hypot(Math.max(tx, vw - tx), Math.max(ty, vh - ty)) + 40;
    L.style.setProperty("--x", `${tx}px`);
    L.style.setProperty("--y", `${ty}px`);

    let raf = 0, entered = false;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = now - t0;
      // 1. The logo appears in the middle, a red line draws under it.
      const a = easeOut(t / 800);
      // 2. It flies to the header logo.
      const f = easeInOut((t - 1100) / 520);
      const x = vw / 2 + (tx - vw / 2) * f, y = vh / 2 + (ty - vh / 2) * f;
      const s = (0.6 + 0.4 * a) * (big + (1 - big) * f);
      G.style.opacity = String(a);
      G.style.transform = `translate(${x - 48}px, ${y - 29.5}px) scale(${s})`;
      LN.style.width = `${180 * easeOut((t - 300) / 600)}px`;
      LN.style.opacity = W.style.opacity = String(Math.min(easeOut((t - 450) / 450), 1 - clamp((t - 1050) / 250)));
      // 3. A circle opens from the logo and shows the panel.
      const r = maxR * easeInOut((t - 1500) / 850);
      L.style.setProperty("--r", `${r}px`);
      R.style.opacity = r > 0 && t < 2350 ? String(1 - clamp((t - 2100) / 250)) : "0";
      if (t >= 1500 && !entered) { entered = true; enter(); }
      if (t < 2400) raf = requestAnimationFrame(frame);
      else html.classList.remove("adm-intro");
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); html.classList.remove("adm-intro"); };
  }, []);

  return (
    <div ref={layer} className="adm-intro-layer" aria-hidden="true">
      <span ref={ring} className="adm-intro-ring" />
      <span className="adm-intro-mid">
        <span ref={line} className="adm-intro-line" />
        <span ref={word} className="adm-intro-word">Bookings admin</span>
      </span>
      <span ref={logo} className="logo adm-intro-logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoImg.src} alt="" />
      </span>
    </div>
  );
}
