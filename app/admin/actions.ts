"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, endSession, isSignedIn, startSession } from "@/lib/auth";
import { deleteBooking, setStatus, STATUSES, type BookingStatus } from "@/lib/db";

export async function login(_: unknown, form: FormData): Promise<{ error: string } | undefined> {
  if (checkPassword(String(form.get("password") || ""))) {
    await startSession();
    redirect("/admin");
  }
  await new Promise((r) => setTimeout(r, 800)); // slow down password guessing
  return { error: "Wrong password." };
}

export async function logout() {
  await endSession();
  redirect("/admin");
}

async function guard() {
  if (!(await isSignedIn())) redirect("/admin");
}

export async function changeStatus(form: FormData) {
  await guard();
  const id = Number(form.get("id"));
  const status = String(form.get("status")) as BookingStatus;
  if (id > 0 && STATUSES.includes(status)) await setStatus(id, status);
  revalidatePath("/admin");
}

export async function removeBooking(form: FormData) {
  await guard();
  const id = Number(form.get("id"));
  if (id > 0) await deleteBooking(id);
  revalidatePath("/admin");
}
