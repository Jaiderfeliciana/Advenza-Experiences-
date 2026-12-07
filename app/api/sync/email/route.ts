import { revalidatePath } from "next/cache";
import { checkSyncToken } from "@/lib/auth";
import { dbConfigured, setSetting } from "@/lib/db";
import { BOOKING_EMAIL_SENDERS } from "@/lib/site";
import { importBookingEmail } from "@/lib/sync";

export const dynamic = "force-dynamic";

/** The Google Apps Script sends each new email from a booking sender (BOOKING_EMAIL_SENDERS) here. */
export async function POST(req: Request) {
  if (!dbConfigured) return Response.json({ error: "The database isn't set up." }, { status: 503 });
  if (!checkSyncToken(req.headers.get("x-advenza-token") || "")) return Response.json({ error: "Wrong key." }, { status: 401 });
  let data: { id?: unknown; from?: unknown; subject?: unknown; body?: unknown };
  try {
    data = await req.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const id = String(data.id ?? "").slice(0, 100);
  const from = String(data.from ?? "").slice(0, 300);
  const subject = String(data.subject ?? "").slice(0, 500);
  let body = String(data.body ?? "").slice(0, 200_000);
  if (/<(div|p|br|table)\b/i.test(body)) {
    body = body.replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|tr|li)>/gi, "\n").replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  }
  const addr = (from.match(/[^\s<>]+@[^\s<>]+/) || [""])[0].toLowerCase();
  if (!id) return Response.json({ error: "No message id." }, { status: 400 });
  if (!BOOKING_EMAIL_SENDERS.includes(addr)) return Response.json({ result: "ignored" });
  try {
    const r = await importBookingEmail(id, addr, subject, body, new URL(req.url).origin);
    await setSetting("email", JSON.stringify({ ...r, subject, from: addr }));
    if (r.id) revalidatePath("/admin");
    return Response.json(r);
  } catch (e) {
    console.error("Email import failed", e);
    return Response.json({ error: "Couldn't save it. Will try again." }, { status: 500 });
  }
}
