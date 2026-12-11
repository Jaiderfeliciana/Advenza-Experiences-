import { after, NextResponse } from "next/server";
import { createPartner, dbConfigured } from "@/lib/db";
import { pushPartner } from "@/lib/push";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Sign-ups from the "Become a partner" form on the home page. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  // Spam trap: a hidden field people never see or fill in.
  if (str(body.website, 200)) return NextResponse.json({ ok: true });
  if (!dbConfigured) {
    return NextResponse.json({ error: "This form is not available right now. Please send it on WhatsApp." }, { status: 503 });
  }

  const p = { name: str(body.name, 80), last_name: str(body.last_name, 80), company: str(body.company, 160), phone: str(body.phone, 40), email: str(body.email, 200) };
  const problems: string[] = [];
  if (!p.name) problems.push("first name");
  if (!p.last_name) problems.push("last name");
  if (!p.company) problems.push("company name");
  if (p.phone.replace(/\D/g, "").length < 7) problems.push("phone number");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) problems.push("a valid email");
  if (problems.length) return NextResponse.json({ error: `Please check: ${problems.join(", ")}.` }, { status: 400 });

  try {
    const id = await createPartner({ name: p.name, last_name: p.last_name, company: p.company, phone: p.phone, email: p.email });
    const adminUrl = new URL("/admin", req.url).toString();
    after(() => pushPartner(id, p, adminUrl).catch((e) => console.error("Partner alert failed", e)));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Saving partner failed", e);
    return NextResponse.json({ error: "We couldn't save your details just now. Please send them on WhatsApp." }, { status: 500 });
  }
}
