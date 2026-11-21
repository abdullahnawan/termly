import Link from "next/link";
import { redirect } from "next/navigation";

import { SyllabusUploadForm } from "@/components/SyllabusUploadForm";
import {
  currentAcademicTerm,
  onboardingDone,
  termLabel,
} from "@/lib/profile";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata = { title: "Upload an outline — Termly" };

export const instant = false;

export default async function SyllabusUploadPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/syllabus");

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("school, term_sequence")
    .eq("id", user.id)
    .maybeSingle();

  if (!onboardingDone(profile?.school, profile?.term_sequence)) {
    redirect("/onboarding");
  }

  const term = currentAcademicTerm(profile?.term_sequence ?? []);

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-rule-soft">
        <div className="mx-auto flex max-w-[64rem] items-baseline justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/dashboard"
            className="font-display text-[1.125rem] font-semibold tracking-tight text-ink"
          >
            Termly
          </Link>
          <Link
            href="/dashboard"
            className="text-[0.875rem] text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            Back
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[64rem] flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">
          Upload an outline
        </h1>
        <p className="mt-2.5 max-w-[46ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          For {termLabel(term)}. The PDF is stored for you; reading the dates
          out of it is next.
        </p>

        <SyllabusUploadForm />
      </main>
    </div>
  );
}
