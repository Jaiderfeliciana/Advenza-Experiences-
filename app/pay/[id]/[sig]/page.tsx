import Image from "next/image";
import { notFound } from "next/navigation";
import logo from "@/assets/images/logo.png";
import { AutoRefresh } from "@/app/admin/ClientBits";
import { checkPaySig } from "@/lib/auth";
import { niceDate, niceTime } from "@/lib/booking-text";
import { dbConfigured, getBooking } from "@/lib/db";
import { CONTACT } from "@/lib/site";

export const dynamic = "force-dynamic";

/** The guest's payment page: the Pay button shows only once the owner has confirmed the booking. */
export default async function PayPage({ params }: { params: Promise<{ id: string; sig: string }> }) {
  const { id: raw, sig } = await params;
  const id = Number(raw);
  if (!dbConfigured || !(id > 0) || !checkPaySig(id, sig)) notFound();
  const b = await getBooking(id);
  const confirmed = b && (b.status === "confirmed" || b.status === "completed");
  const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

  return (
    <main className="pay-main">
      {b?.status === "new" && <AutoRefresh every={20} />}
      <header className="pay-head">
        <Image src={logo} alt="Advenza" width={72} height={72} priority />
        <div>
          <h1>Your booking #{id}</h1>
          <p>Advenza Experience · Aruba</p>
        </div>
      </header>

      {!b || b.status === "cancelled" ? (
        <div className="pay-state off">
          <strong>This booking was cancelled.</strong>Questions? Message us on <a href={CONTACT.whatsapp}>WhatsApp</a>.
        </div>
      ) : (
        <>
          <div className="pay-card">
            <div className="pay-row"><span>Ride</span><span>{b.service}{b.vehicle ? ` · ${b.vehicle}` : ""}</span></div>
            <div className="pay-row"><span>When</span><span>{niceDate(b.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} at {niceTime(b.time)}</span></div>
            {b.pickup && <div className="pay-row"><span>Pickup</span><span>{b.pickup}</span></div>}
            {b.dropoff && <div className="pay-row"><span>Drop-off</span><span>{b.dropoff}</span></div>}
            <div className="pay-row"><span>Passengers</span><span>{b.pax}</span></div>
            <div className="pay-row total"><span>Amount</span><span>{b.price != null ? `${usd(b.price)} USD` : "We'll send you the price"}</span></div>
          </div>
          {confirmed ? (
            <>
              <div className="pay-state ok"><strong>✓ Your ride is confirmed.</strong>You can pay securely online now.</div>
              <a className="pay-go" href={CONTACT.pay} target="_blank" rel="noopener">Pay online{b.price != null ? ` · ${usd(b.price)}` : ""}</a>
              <p className="pay-small">Opens our secure payment page in a new tab. Please add reference <b>#{id}</b> with your payment.</p>
            </>
          ) : (
            <div className="pay-state wait">
              <strong>Waiting for confirmation</strong>
              We&apos;re checking your ride. The Pay button appears here as soon as we confirm it. This page updates by itself.
            </div>
          )}
          <p className="pay-small">Keep this page to pay later. Questions? <a href={CONTACT.whatsapp}>WhatsApp us</a>.</p>
        </>
      )}
    </main>
  );
}
