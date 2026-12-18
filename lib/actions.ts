"use server";

import { revalidatePath } from "next/cache";
import { resetDemoData } from "./seed";

export async function resetDemoDataAction() {
  await resetDemoData();
  revalidatePath("/", "layout");
}
