import type { Metadata } from "next";
import "./drivers.css";

export const metadata: Metadata = {
  title: "Advenza trips",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function DriversLayout({ children }: { children: React.ReactNode }) {
  return <div className="drv">{children}</div>;
}
