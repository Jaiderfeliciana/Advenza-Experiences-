import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { GOOGLE_ADS_ID } from "@/lib/ads";
import "./globals.css";

const montserrat = localFont({
  src: [{ path: "../assets/fonts/montserrat-latin.woff2", weight: "300 900", style: "normal" }],
  variable: "--font-montserrat",
  display: "swap",
});

const description =
  "Private transport across Aruba in a Chevrolet Suburban, Ford Transit or Hyundai County bus. Airport transfers, island tours and nights out — open 24/7.";

export const metadata: Metadata = {
  title: "Advenza Experience – Private transport in Aruba",
  description,
  openGraph: {
    title: "Advenza Experience – Arrive like a VIP",
    description,
    type: "website",
    locale: "en_US",
  },
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={montserrat.variable}>
      <body>
        {children}
        {GOOGLE_ADS_ID && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}`} strategy="afterInteractive" />
            <Script id="google-ads" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(GOOGLE_ADS_ID)});`}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
