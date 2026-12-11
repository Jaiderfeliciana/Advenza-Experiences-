import { listBookings, SOURCES } from "@/lib/db";
import { aiConfigured } from "@/lib/ai-booking";
import BookingForm from "../../BookingForm";
import { arubaDate, partnerOptions, requireAdmin, Shell } from "../../ui";

export const dynamic = "force-dynamic";

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireAdmin();
  const { day } = await searchParams;
  const others = (await listBookings()).map(({ id, vehicle, date, time, name, status }) => ({ id, vehicle, date, time, name, status }));
  const date = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : arubaDate();
  return (
    <Shell signedIn>
      <h1 className="adm-h1">New booking</h1>
      <BookingForm
        others={others}
        sources={SOURCES}
        ai={aiConfigured}
        partners={await partnerOptions()}
        initial={{
          status: "confirmed", source: "manual", price: "", service: "Airport Transfer", vehicle: "Chevrolet Suburban", date, time: "",
          pickup: "", dropoff: "", pax: "", airline: "", flight: "", activities: "", name: "", email: "", phone: "", notes: "",
        }}
      />
    </Shell>
  );
}
