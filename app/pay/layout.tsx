import type { Metadata } from "next";
import "./pay.css";

export const metadata: Metadata = { title: "Your Advenza booking · Payment", robots: { index: false, follow: false } };

export default function PayLayout({ children }: { children: React.ReactNode }) {
  return <div className="pay">{children}</div>;
}
