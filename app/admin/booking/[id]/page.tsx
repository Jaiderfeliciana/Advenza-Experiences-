import { notFound } from "next/navigation";
import { getBooking, listBookings, SOURCES } from "@/lib/db";
import BookingForm from "../../BookingForm";
import { partnerOptions, requireAdmin, Shell } from "../../ui";

export const dynamic = "force-dynamic";

export default async function EditBookingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const b = id > 0 ? await getBooking(id) : null;
  if (!b) notFound();
  const others = (await listBookings()).map(({ id, vehicle, date, time, name, status }) => ({ id, vehicle, date, time, name, status }));
  return (
    <Shell signedIn>
      <h1 className="adm-h1">Edit booking #{b.id}</h1>
      <BookingForm
        others={others}
        sources={SOURCES}
        partners={await partnerOptions()}
        initial={{
          id: b.id, status: b.status, source: b.source, price: b.price != null ? String(b.price) : "", service: b.service,
          vehicle: b.vehicle, date: b.date, time: b.time, pickup: b.pickup, dropoff: b.dropoff, pax: String(b.pax),
          airline: b.airline, flight: b.flight, activities: b.activities, name: b.name, email: b.email, phone: b.phone, notes: b.notes,
          partner_id: b.partner_id ? String(b.partner_id) : "",
        }}
      />
    </Shell>
  );
}
