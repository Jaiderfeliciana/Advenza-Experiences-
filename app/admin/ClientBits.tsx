"use client";

import { useActionState, useEffect, useState } from "react";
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

/** "Send a test alert" button for the ntfy phone alerts. */
export function TestAlertButton({ action }: { action: (s: unknown) => Promise<{ ok?: boolean; error?: string }> }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="adm-row">
      <button type="submit" className="adm-btn primary" disabled={pending}>{pending ? "Sending…" : "Send a test alert"}</button>
      {state?.ok && <span className="adm-hint">Sent. Your phone should ring now.</span>}
      {state?.error && <span className="adm-error-inline">{state.error}</span>}
    </form>
  );
}
