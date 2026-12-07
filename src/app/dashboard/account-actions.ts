"use server";

import { redirect } from "next/navigation";

import { deleteTermlyCalendar } from "@/lib/google/calendar";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getUser } from "@/lib/supabase/server";

export type DeleteMyDataState = {
  ok?: boolean;
  error?: string;
};

/**
 * Erases the signed-in student's Termly data: Google Termly calendar, outline
 * PDFs, then the auth user (cascades profiles, courses, assessments, tokens).
 */
export async function deleteMyData(
  confirmation: string,
): Promise<DeleteMyDataState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  if (confirmation.trim().toUpperCase() !== "DELETE") {
    return { error: "Type DELETE to confirm." };
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  try {
    await deleteTermlyCalendar({ userId: user.id });
  } catch (calendarError) {
    console.error("delete Termly calendar during account wipe failed", calendarError);
  }

  const { data: outlines } = await supabase
    .from("syllabi")
    .select("file_path")
    .eq("user_id", user.id);

  const paths = (outlines ?? [])
    .map((row) => row.file_path)
    .filter((path): path is string => Boolean(path));

  if (paths.length > 0) {
    const removed = await supabase.storage.from("syllabi").remove(paths);
    if (removed.error) {
      console.error("syllabi wipe failed", removed.error.message);
    }
  }

  // Best-effort: clear any leftover objects under uid/ if list works.
  const listed = await admin.storage.from("syllabi").list(user.id, { limit: 100 });
  if (listed.data && listed.data.length > 0) {
    for (const folder of listed.data) {
      const nested = await admin.storage
        .from("syllabi")
        .list(`${user.id}/${folder.name}`, { limit: 100 });
      const nestedPaths = (nested.data ?? []).map(
        (file) => `${user.id}/${folder.name}/${file.name}`,
      );
      if (nestedPaths.length > 0) {
        await admin.storage.from("syllabi").remove(nestedPaths);
      }
    }
  }

  if (user.email) {
    await admin.from("waitlist").delete().eq("email", user.email.toLowerCase());
  }

  // Clear the browser session before removing the auth user.
  await supabase.auth.signOut();

  const { error: authError } = await admin.auth.admin.deleteUser(user.id);
  if (authError) {
    console.error("auth deleteUser failed", authError.message);
    return { error: "Couldn't delete the account. Email support." };
  }

  redirect("/?deleted=1");
}
