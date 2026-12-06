import { revalidatePath } from "next/cache";
import { checkActionSig } from "@/lib/auth";
import { dbConfigured, deleteBooking, getBooking, setStatus } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * The Confirm / Delete buttons on the phone alert (ntfy) call this.
 * Each link is signed for one booking and one action, so it can't be used for anything else.
 */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = Number(q.get("id"));
  const act = q.get("act") || "";
  if (!dbConfigured || !(id > 0) || !["confirm", "delete"].includes(act) || !checkActionSig(id, act, q.get("sig") || "")) {
    return new Response("Not allowed.", { status: 403 });
  }
  const b = await getBooking(id);
  if (!b) return new Response(`Booking #${id} was already deleted.`);
  if (act === "confirm") await setStatus(id, "confirmed");
  else await deleteBooking(id);
  revalidatePath("/admin");
  return new Response(act === "confirm" ? `Booking #${id} confirmed.` : `Booking #${id} deleted.`);
}
