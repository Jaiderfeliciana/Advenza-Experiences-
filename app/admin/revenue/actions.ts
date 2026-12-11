"use server";

import { revalidatePath } from "next/cache";
import { isSignedIn } from "@/lib/auth";
import { setBookingPrice } from "@/lib/db";

/** Saves the prices typed in the "Bookings without a price" box. */
export async function savePrices(list: { id: number; price: number }[]): Promise<{ saved: number; error?: string }> {
  if (!(await isSignedIn())) return { saved: 0, error: "Signed out. Reload the page and sign in again." };
  let saved = 0;
  for (const { id, price } of list.slice(0, 500)) {
    const n = Number(price);
    if (!(Number(id) > 0) || !Number.isFinite(n) || n < 0 || n >= 1e7) continue;
    await setBookingPrice(Number(id), Math.round(n * 100) / 100);
    saved++;
  }
  revalidatePath("/admin");
  revalidatePath("/admin/revenue");
  return { saved };
}
