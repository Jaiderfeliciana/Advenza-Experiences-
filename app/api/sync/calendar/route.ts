import { checkSyncToken } from "@/lib/auth";
import { dbConfigured, setSetting } from "@/lib/db";
import { calendarEvents, remindUnanswered } from "@/lib/sync";

export const dynamic = "force-dynamic";

/** The Google Apps Script reads the bookings from here and copies them into Google Calendar. */
export async function GET(req: Request) {
  if (!dbConfigured) return Response.json({ error: "The database isn't set up." }, { status: 503 });
  if (!checkSyncToken(req.headers.get("x-advenza-token") || "")) return Response.json({ error: "Wrong key." }, { status: 401 });
  try {
    const origin = new URL(req.url).origin;
    const data = await calendarEvents(origin);
    await remindUnanswered(origin).catch((e) => console.error("Repeat alerts failed", e));
    await setSetting("calendar", String(data.events.length));
    await setSetting("script", req.headers.get("x-advenza-script") || "1");
    return Response.json(data, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("Calendar feed failed", e);
    return Response.json({ error: "Couldn't load the bookings." }, { status: 500 });
  }
}
