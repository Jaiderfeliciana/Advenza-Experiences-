"use client";

import { useEffect } from "react";

/**
 * Scroll and pointer effects for the whole page, written in plain JS:
 * smooth wheel scrolling, the hero zoom, fade-up reveals, heading "fill",
 * fleet cards sliding in, the growing footer headline, magnetic buttons
 * and the dot grid that follows the pointer.
 * Everything switches off for people who ask for reduced motion.
 */
export default function Motion() {
  useEffect(() => {
    const doc = document;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const all = <T extends HTMLElement = HTMLElement>(sel: string) => Array.from(doc.querySelectorAll<T>(sel));
    const one = (sel: string) => doc.querySelector<HTMLElement>(sel);
    const root = () => doc.scrollingElement || doc.documentElement;
    const getY = () => window.scrollY;
    const maxY = () => root().scrollHeight - window.innerHeight;

    const M = { y: 0, lastY: 0, target: 0, lerp: 0.1, smoothing: false, sk: 0, raf: 0, on: false, vh: 800, extra: 0, pending: [] as HTMLElement[] };

    const hero = one('[data-fx="hero"]');
    const ups = all('[data-fx="up"]');
    const fills = all('[data-fx="fill"]');
    const cards = all('[data-fx="card"]');
    const grow = one('[data-fx="grow"]');
    const H = {
      img: one('[data-fx="hero-img"]'),
      shade: one('[data-fx="hero-shade"]'),
      fade: one('[data-fx="hero-fade"]'),
      text: one('[data-fx="hero-text"]'),
      cue: one('[data-fx="hero-cue"]'),
    };

    const measure = () => {
      M.vh = window.innerHeight || 800;
      M.on = !reduce && M.vh <= 1400;
      M.extra = M.on ? 700 : 0;
      // The hero gets extra scroll length so the photo can zoom while it stays pinned.
      if (hero) hero.style.height = M.extra ? `calc(max(560px, min(860px, 100vh)) + ${M.extra}px)` : "";
    };

    const finalState = () => {
      ups.forEach((el) => { el.style.opacity = ""; el.style.transform = ""; el.style.transition = ""; });
      fills.forEach((el) => { el.style.backgroundImage = ""; el.style.backgroundClip = ""; el.style.webkitBackgroundClip = ""; el.style.webkitTextFillColor = ""; });
      cards.forEach((el) => {
        el.style.opacity = ""; el.style.transform = "";
        const im = el.querySelector<HTMLElement>('[data-fx="cardimg"] img');
        if (im) im.style.transform = "";
      });
      if (grow) { grow.style.transform = ""; grow.style.opacity = ""; }
      Object.values(H).forEach((el) => { if (el) { el.style.transform = ""; el.style.opacity = ""; el.style.filter = ""; } });
      M.pending = [];
    };

    const setupReveals = () => {
      ups.forEach((el) => {
        el.style.opacity = "0";
        el.style.transform = "translateY(36px)";
        const d = (Number(el.dataset.delay) || 0) / 1000;
        el.style.transition = `opacity 1s cubic-bezier(.2,.7,.1,1) ${d}s, transform 1.1s cubic-bezier(.2,.7,.1,1) ${d}s`;
      });
      M.pending = ups.slice();
      fills.forEach((el) => {
        const c = getComputedStyle(el).color;
        const dim = c.replace("rgb(", "rgba(").replace(")", ", 0.16)");
        el.style.backgroundImage = `linear-gradient(180deg, ${c} 50%, ${dim} 50%)`;
        el.style.backgroundSize = "100% 200%";
        el.style.webkitBackgroundClip = "text";
        el.style.backgroundClip = "text";
        el.style.webkitTextFillColor = "transparent";
      });
    };

    const progress = (el: HTMLElement, startFrac: number, endFrac: number) => {
      const top = el.getBoundingClientRect().top;
      return clamp((M.vh * startFrac - top) / (M.vh * (startFrac - endFrac)), 0, 1);
    };

    const paint = () => {
      if (!M.on) return;
      if (M.pending.length) {
        M.pending = M.pending.filter((el) => {
          if (el.getBoundingClientRect().top < M.vh * 0.9 || getY() >= maxY() - 2) {
            el.style.opacity = "1"; el.style.transform = "none";
            return false;
          }
          return true;
        });
      }
      if (hero && M.extra) {
        const p = clamp(-hero.getBoundingClientRect().top / M.extra, 0, 1);
        const z = ease(p);
        if (H.img) { H.img.style.transform = `scale(${(1 + z * 1.6).toFixed(4)})`; H.img.style.filter = `brightness(${(1 + z * 0.35).toFixed(3)})`; }
        if (H.shade) H.shade.style.opacity = String(1 - Math.min(1, p * 1.6));
        if (H.text) { H.text.style.opacity = String(Math.max(0, 1 - p * 2.6)); H.text.style.transform = `translateY(${(-p * 90).toFixed(1)}px)`; }
        if (H.cue) H.cue.style.opacity = String(Math.max(0, 1 - p * 4));
        if (H.fade) H.fade.style.opacity = String(Math.max(0, (p - 0.72) / 0.28));
      }
      // Headings fill top to bottom, line after line.
      for (let i = 0; i < fills.length; i += 2) {
        const pair = [fills[i], fills[i + 1]].filter(Boolean);
        const t = progress(pair[0], 0.85, 0.4);
        pair.forEach((el, k) => {
          const q = clamp(t * pair.length - k, 0, 1);
          el.style.backgroundPosition = `0 ${(100 - q * 100).toFixed(1)}%`;
        });
      }
      // Fleet cards drive in from the right, photos settle, and lean with scroll speed.
      cards.forEach((el) => {
        const i = Number(el.dataset.i) || 0;
        const t = ease(clamp(progress(el, 1.0, 0.55) * 1.25 - i * 0.12, 0, 1));
        el.style.opacity = String(0.15 + 0.85 * t);
        el.style.transform = `translate3d(${((1 - t) * 160).toFixed(1)}px,${((1 - t) * 30).toFixed(1)}px,0) skewY(${M.sk.toFixed(2)}deg)`;
        const im = el.querySelector<HTMLElement>('[data-fx="cardimg"] img');
        if (im) im.style.transform = `scale(${(1.25 - 0.25 * t).toFixed(4)})`;
      });
      // Closing headline grows in.
      if (grow) {
        const t = ease(progress(grow, 1.0, 0.5));
        grow.style.transform = `scale(${(0.8 + 0.2 * t).toFixed(4)})`;
        grow.style.opacity = String(0.15 + 0.85 * t);
      }
    };

    const loop = () => {
      M.raf = 0;
      if (M.smoothing) {
        M.y += (M.target - M.y) * M.lerp;
        if (Math.abs(M.target - M.y) < 0.5) { M.y = M.target; M.smoothing = false; }
        window.scrollTo(0, M.y);
      }
      const y = getY();
      const vel = y - M.lastY;
      M.lastY = y;
      M.sk += (clamp(-vel * 0.22, -6, 6) - M.sk) * 0.18;
      if (Math.abs(M.sk) < 0.01) M.sk = 0;
      paint();
      if (M.smoothing || Math.abs(M.sk) > 0.01 || vel !== 0) M.raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!M.raf) M.raf = requestAnimationFrame(loop); };

    const onScroll = () => { if (!M.smoothing) { M.y = getY(); M.target = M.y; } kick(); };
    // Smooth wheel scrolling (desktop mouse/trackpad only).
    const onWheel = (e: WheelEvent) => {
      if (!M.on || !fine || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const t = e.target as Element | null;
      if (t?.closest?.("textarea, select, [data-native-scroll]")) return;
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? M.vh : 1);
      if (!M.smoothing) M.y = getY();
      M.target = clamp((M.smoothing ? M.target : M.y) + d, 0, maxY());
      M.lerp = 0.1; M.smoothing = true; kick();
    };
    // Smooth in-page anchor links.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!a || !M.on) return;
      const id = a.getAttribute("href")!.slice(1);
      const target = id ? doc.getElementById(id) : null;
      if (!target) return;
      e.preventDefault();
      if (!M.smoothing) M.y = getY();
      M.target = id === "top" ? 0 : clamp(getY() + target.getBoundingClientRect().top, 0, maxY());
      M.lerp = 0.07; M.smoothing = true; kick();
    };
    const onResize = () => { const was = M.on; measure(); if (was && !M.on) finalState(); kick(); };

    // Magnetic buttons follow the pointer a little.
    const mags = all('[data-fx="mag"]').map((el) => {
      const move = (e: PointerEvent) => {
        if (!M.on || !fine) return;
        const r = el.getBoundingClientRect();
        el.style.transition = "transform .35s cubic-bezier(.2,.7,.1,1)";
        el.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.3).toFixed(1)}px,${((e.clientY - r.top - r.height / 2) * 0.35).toFixed(1)}px)`;
      };
      const leave = () => { el.style.transform = "translate(0,0)"; };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return { el, move, leave };
    });

    // Dot-grid glow follows the pointer inside its section.
    const dotLayers = all(".dots").map((layer) => {
      const sec = layer.parentElement!;
      const dots = Array.from(layer.querySelectorAll<HTMLElement>("i"));
      const move = (e: PointerEvent) => {
        if (reduce || !fine) return;
        const r = layer.getBoundingClientRect();
        const x = `${(e.clientX - r.left).toFixed(0)}px`, y = `${(e.clientY - r.top).toFixed(0)}px`;
        dots.forEach((d) => { d.style.setProperty("--mx", x); d.style.setProperty("--my", y); });
      };
      const leave = () => dots.forEach((d) => { d.style.removeProperty("--mx"); d.style.removeProperty("--my"); });
      sec.addEventListener("pointermove", move);
      sec.addEventListener("pointerleave", leave);
      return { sec, move, leave };
    });

    measure();
    if (M.on) setupReveals(); else finalState();
    M.y = M.lastY = M.target = getY();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);
    doc.addEventListener("click", onClick, true);
    kick();
    const late = window.setTimeout(kick, 400);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      doc.removeEventListener("click", onClick, true);
      mags.forEach((m) => { m.el.removeEventListener("pointermove", m.move); m.el.removeEventListener("pointerleave", m.leave); });
      dotLayers.forEach((d) => { d.sec.removeEventListener("pointermove", d.move); d.sec.removeEventListener("pointerleave", d.leave); });
      if (M.raf) cancelAnimationFrame(M.raf);
      clearTimeout(late);
      finalState();
      if (hero) hero.style.height = "";
    };
  }, []);

  return null;
}
