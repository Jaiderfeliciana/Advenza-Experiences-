import type { Metadata } from "next";
import { PLANNER_URL } from "@/lib/site";

// Owner shortcut: yoursite/bookings opens the Advenza Bookings planner on claude.ai.
// It is not linked anywhere on the site and is hidden from search engines.
export const metadata: Metadata = {
  title: "Advenza Bookings",
  robots: { index: false, follow: false },
};

export default function BookingsRedirect() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <meta httpEquiv="refresh" content={`0;url=${PLANNER_URL}`} />
      <div style={{ display: "flex", flexDirection: "column", gap: 18, alignItems: "center" }}>
        <p style={{ margin: 0, fontSize: 15, color: "#bdbdbd" }}>Opening the Advenza Bookings planner…</p>
        <a href={PLANNER_URL} className="btn btn-red">Open bookings</a>
        <p style={{ margin: 0, fontSize: 13, color: "#8f8f8f", maxWidth: 360, lineHeight: 1.6 }}>
          Sign in to Claude with an account the planner is shared with.
        </p>
      </div>
    </main>
  );
}
