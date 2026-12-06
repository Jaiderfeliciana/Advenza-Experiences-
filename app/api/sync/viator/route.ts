import { revalidatePath } from "next/cache";
import { checkSyncToken } from "@/lib/auth";
import { dbConfigured, setSetting } from "@/lib/db";
import { importViatorEmail } from "@/lib/sync";

export const dynamic = "force-dynamic";

/** The Google Apps Script sends each new Viator email here. */
export async function POST(req: Request) {
  if (!dbConfigured) return Response.json({ error: "The database isn't set up." }, { status: 503 });
  if (!checkSyncToken(req.headers.get("x-advenza-token") || "")) return Response.json({ error: "Wrong key." }, { status: 401 });
  let data: { subject?: unknown; body?: unknown };
  try {
    data = await req.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const subject = String(data.subject ?? "").slice(0, 500);
  const body = String(data.body ?? "").slice(0, 200_000);
  try {
    const r = await importViatorEmail(subject, body, new URL(req.url).origin);
    await setSetting("viator", JSON.stringify({ ...r, subject }));
    if (r.id) revalidatePath("/admin");
    return Response.json(r);
  } catch (e) {
    console.error("Viator import failed", e);
    return Response.json({ error: "Couldn't save it. Will try again." }, { status: 500 });
  }
}
