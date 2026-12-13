import { NextResponse } from "next/server";
import { checkPaySig } from "@/lib/auth";
import { dbConfigured, getBooking } from "@/lib/db";

export const dynamic = "force-dynamic";

/** The guest's booking status, for the payment step: the Pay button shows once the owner confirms. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = Number(q.get("id"));
  if (!dbConfigured || !(id > 0) || !checkPaySig(id, q.get("sig") || "")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await getBooking(id);
  return NextResponse.json({ status: b ? b.status : "cancelled", price: b?.price ?? null }, { headers: { "Cache-Control": "no-store" } });
}
