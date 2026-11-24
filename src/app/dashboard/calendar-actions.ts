"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export type ResetCalendarState = {
  ok?: boolean;
  error?: string;
  token?: string;
};

/** Issue a new feed secret. Old URL stops working immediately. */
export async function resetCalendarToken(): Promise<ResetCalendarState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  const token = randomBytes(32).toString("hex");
  const admin = createAdminClient();
  const { error } = await admin
    .from("calendar_tokens")
    .update({ token })
    .eq("user_id", user.id);

  if (error) {
    return { error: "Couldn't reset the feed link." };
  }

  revalidatePath("/dashboard");
  return { ok: true, token };
}
