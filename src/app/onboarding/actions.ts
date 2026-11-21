"use server";

import { isOfferedTerm, withCurrentTerm } from "@/lib/profile";
import { createClient, getUser } from "@/lib/supabase/server";
import { onboardingInputSchema } from "@/lib/validation/onboarding";

export type OnboardingState = {
  ok?: boolean;
  error?: string;
  school?: string;
  term?: string;
};

export async function saveOnboarding(formData: FormData): Promise<OnboardingState> {
  const user = await getUser();
  if (!user) return { error: "Sign in again." };

  const parsed = onboardingInputSchema.safeParse({
    school: formData.get("school"),
    term: formData.get("term"),
  });
  if (!parsed.success) return { error: "Pick your school and term." };

  const now = new Date();
  if (!isOfferedTerm(parsed.data.term, now)) {
    return { error: "That term isn't open." };
  }

  const supabase = await createClient();
  const existing = await supabase
    .from("profiles")
    .select("term_sequence")
    .eq("id", user.id)
    .maybeSingle();

  if (existing.error || !existing.data) {
    return { error: "Couldn't save that. Try again." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      school: parsed.data.school,
      term_sequence: withCurrentTerm(existing.data.term_sequence, parsed.data.term),
    })
    .eq("id", user.id);

  if (error) return { error: "Couldn't save that. Try again." };

  return { ok: true, school: parsed.data.school, term: parsed.data.term };
}
