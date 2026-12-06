"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Re-fetches the bookings every minute so new ones show up without reloading. */
export function AutoRefresh({ every = 60 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}

/** A submit button that asks first. */
export function ConfirmButton({ children, message, className }: { children: React.ReactNode; message: string; className?: string }) {
  return (
    <button type="submit" className={className} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}

/** Copies a block of text, with a fallback of selecting it. */
export function CopyBox({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  const copy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.parentElement?.querySelector("textarea");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      box?.select();
      document.execCommand("copy");
    }
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  };
  return (
    <div className="adm-copy">
      <button type="button" className="btn btn-red" onClick={copy}>{done ? "Copied ✓" : label}</button>
      <textarea readOnly value={text} rows={10} onFocus={(e) => e.currentTarget.select()} aria-label="Script" />
    </div>
  );
}
