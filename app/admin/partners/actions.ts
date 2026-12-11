"use server";

import { isSignedIn } from "@/lib/auth";
import {
  addCommission, addPartner, deleteCommission, deletePartner, getSettings, listPartners, setSetting, settlePartner,
  updateCommission, updatePartner,
  type Commission, type Partner,
} from "@/lib/db";

async function guard() {
  if (!(await isSignedIn())) throw new Error("Signed out. Reload the page and sign in again.");
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, max = 1e7) => {
  const n = typeof v === "number" ? v : Number.NaN;
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : null;
};
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export async function newCommissionRow() {
  await guard();
  return addCommission();
}

export async function saveCommissionRow(c: Commission) {
  await guard();
  await updateCommission({
    id: Number(c.id),
    booking_date: day(c.booking_date),
    client: text(c.client, 160),
    partner_id: Number(c.partner_id) > 0 ? Number(c.partner_id) : null,
    via: text(c.via, 40),
    service: text(c.service, 60),
    amount: num(c.amount),
    viator_fee: num(c.viator_fee),
    paid: Boolean(c.paid),
    paid_date: day(c.paid_date),
    booking_id: null, // never changed from the sheet
  });
}

export async function removeCommissionRow(id: number) {
  await guard();
  await deleteCommission(Number(id));
}

export async function newPartnerRow() {
  await guard();
  return addPartner();
}

export async function savePartnerRow(p: Omit<Partner, "created_at">) {
  await guard();
  await updatePartner({
    id: Number(p.id),
    name: text(p.name, 80),
    last_name: text(p.last_name, 80),
    company: text(p.company, 160),
    phone: text(p.phone, 40),
    email: text(p.email, 200),
    rate: num(p.rate, 100),
  });
}

export async function removePartnerRow(id: number) {
  await guard();
  await deletePartner(Number(id));
}

export async function saveCommissionRate(rate: number) {
  await guard();
  const r = num(rate, 100);
  if (r == null) throw new Error("The rate must be between 0 and 100.");
  await setSetting("commission_rate", String(r));
}

/** Marks everything still owed to one partner as paid today. */
export async function settlePartnerRow(partnerId: number) {
  await guard();
  const [settings, partners] = await Promise.all([getSettings(), listPartners()]);
  const p = partners.find((x) => x.id === Number(partnerId));
  if (!p) throw new Error("That partner no longer exists.");
  const rate = p.rate ?? (Number(settings.commission_rate?.v ?? 15) || 0);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Aruba" }).format(new Date());
  const amount = await settlePartner(p.id, rate, today);
  return { amount, today };
}
