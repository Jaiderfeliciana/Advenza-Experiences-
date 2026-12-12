import { arubaDay, sendDayList } from "@/lib/driver-alerts";
import { dbConfigured, getSettings, listFrom, setSetting } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Sends the drivers' phones the day's list: ?when=morning (today's trips, 7:00 Aruba time) or
 * ?when=evening (tomorrow's trips, 20:00). Run by Vercel Cron (vercel.json). Each list goes out
 * at most once a day, so calling it again does nothing.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed", { status: 401 });
  if (!dbConfigured) return new Response("No database", { status: 503 });
  const when = new URL(req.url).searchParams.get("when") === "evening" ? "evening" : "morning";
  const day = arubaDay(when === "evening" ? 1 : 0);
  const key = `drivers_list_${when}`;
  if ((await getSettings())[key]?.v === day) return new Response(`Already sent the ${when} list for ${day}.`);
  await setSetting(key, day);
  const n = await sendDayList(day, when === "evening" ? "Tomorrow" : "Today", await listFrom(day));
  return new Response(`Sent the ${when} list for ${day}: ${n} trips.`);
}
