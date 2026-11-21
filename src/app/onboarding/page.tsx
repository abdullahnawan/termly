import Link from "next/link";
import { redirect } from "next/navigation";

import { OnboardingForm } from "@/components/OnboardingForm";
import {
  SCHOOLS,
  currentAcademicTerm,
  currentTermCode,
  termChoices,
  termLabel,
} from "@/lib/profile";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata = { title: "Your term — Termly" };

export const instant = false;

export default async function OnboardingPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/onboarding");

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("school, term_sequence")
    .eq("id", user.id)
    .maybeSingle();

  const now = new Date();
  const saved = currentAcademicTerm(profile?.term_sequence ?? []);
  const choices = termChoices(now);
  if (saved && termLabel(saved) && !choices.some((choice) => choice.code === saved)) {
    choices.unshift({ code: saved, label: termLabel(saved) ?? saved });
  }

  const school = profile?.school ?? SCHOOLS[0].id;
  const term = saved && choices.some((choice) => choice.code === saved)
    ? saved
    : currentTermCode(now);

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-rule-soft">
        <div className="mx-auto flex max-w-[64rem] items-baseline justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="font-display text-[1.125rem] font-semibold tracking-tight text-ink"
          >
            Termly
          </Link>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-[0.875rem] text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[64rem] flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">
          Which term is this?
        </h1>
        <p className="mt-2.5 max-w-[46ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          School and term are how Termly finds an outline your classmates have
          already confirmed, before it reads a PDF.
        </p>

        <OnboardingForm school={school} term={term} choices={choices} />
      </main>
    </div>
  );
}
