import { payPath } from "@/lib/auth";
import { after, NextResponse } from "next/server";
import { createBooking, dbConfigured, type NewBooking } from "@/lib/db";
import { notifyOwner } from "@/lib/notify";
import { pushNewBooking } from "@/lib/push";
import { suggestPrice } from "@/lib/booking-text";
import { ALL_SERVICES, VEHICLE_CAPACITY, VEHICLE_OPTIONS } from "@/lib/site";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Booking requests from the form on the home page. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Spam trap: a hidden field people never see or fill in.
  if (str(body.company, 200)) return NextResponse.json({ ok: true, id: 0 });

  if (!dbConfigured) {
    return NextResponse.json({ error: "Online booking is not available right now. Please send it on WhatsApp." }, { status: 503 });
  }

  const b: NewBooking = {
    service: str(body.service, 60),
    vehicle: str(body.vehicle, 60),
    date: str(body.date, 10),
    time: str(body.time, 5),
    pickup: str(body.pickup, 200),
    dropoff: str(body.dropoff, 200),
    pax: Math.floor(Number(body.pax)),
    airline: str(body.airline, 80),
    flight: str(body.flight, 20).toUpperCase(),
    activities: str(body.activities, 1500),
    name: str(body.name, 120),
    email: str(body.email, 200),
    phone: str(body.phone, 40),
    notes: str(body.notes, 2000),
  };

  const problems: string[] = [];
  if (!ALL_SERVICES.includes(b.service)) problems.push("service");
  if (!(VEHICLE_OPTIONS as readonly string[]).includes(b.vehicle)) problems.push("vehicle");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) problems.push("date");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) problems.push("time");
  if (!b.pickup) problems.push("pickup location");
  const cap = VEHICLE_CAPACITY[b.vehicle as keyof typeof VEHICLE_CAPACITY] ?? 25;
  if (!(b.pax >= 1 && b.pax <= cap)) problems.push("passengers");
  if (!b.name) problems.push("full name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) problems.push("a valid email");
  if (b.phone.replace(/\D/g, "").length < 7) problems.push("phone number");
  if (problems.length) {
    return NextResponse.json({ error: `Please check: ${problems.join(", ")}.` }, { status: 400 });
  }

  try {
    // "Send on WhatsApp" saves the booking too, so it's in the panel even before the owner reads the chat.
    const source = body.source === "whatsapp" ? "whatsapp" : "website";
    const partner = Math.floor(Number(body.partner));
    // Priced from the rates on the website, so the booking counts in the revenue straight away.
    const price = suggestPrice(b.service, b.vehicle, b.pax);
    const id = await createBooking(b, source, partner > 0 ? partner : null, price);
    // Email the owner after answering the guest; a failed email never loses the booking.
    const adminUrl = new URL("/admin", req.url).toString();
    after(() => notifyOwner(id, b, adminUrl, source, price).catch((e) => console.error("Booking email failed", e)));
    after(() => pushNewBooking(id, { ...b, price }, source, adminUrl).catch((e) => console.error("Phone alert failed", e)));
    return NextResponse.json({ ok: true, id, price, pay: payPath(id) });
  } catch (e) {
    console.error("Saving booking failed", e);
    return NextResponse.json({ error: "We couldn't save your booking just now. Please send it on WhatsApp." }, { status: 500 });
  }
}
