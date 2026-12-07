// Google Ads conversion tracking. Turned on by two settings in Vercel (then redeploy):
//   NEXT_PUBLIC_GOOGLE_ADS_ID               e.g. AW-123456789 (Google Ads → Goals → Conversions → the tag)
//   NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_LABEL e.g. AbC-D_efG-h12_34-567 (the "Booking" conversion action's label)
// Without them nothing is loaded.

export const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || "";
const LABEL = process.env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_LABEL || "";

type Gtag = (...args: unknown[]) => void;

/** Tells Google Ads a booking was made (once per booking number), so it can see which ads bring bookings. */
export function trackBooking(id?: number) {
  if (!GOOGLE_ADS_ID || !LABEL || typeof window === "undefined") return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  gtag?.("event", "conversion", { send_to: `${GOOGLE_ADS_ID}/${LABEL}`, ...(id ? { transaction_id: String(id) } : {}) });
}
