"use server";

import { revalidatePath } from "next/cache";
import { isSignedIn } from "@/lib/auth";
import { newDriversLink } from "@/lib/drivers";

export async function makeNewDriversLink() {
  if (!(await isSignedIn())) return;
  await newDriversLink();
  revalidatePath("/admin/drivers");
}
