"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { EVENTS, capture } from "@/lib/analytics/posthog";
import { SCHOOLS } from "@/lib/profile";
import { saveOnboarding } from "@/app/onboarding/actions";

type Choice = { code: string; label: string };

export function OnboardingForm({
  school,
  term,
  choices,
}: {
  school: string;
  term: string;
  choices: Choice[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);

    const result = await saveOnboarding(new FormData(event.currentTarget));

    if (!result.ok || !result.school || !result.term) {
      setError(result.error ?? "Couldn't save that. Try again.");
      setPending(false);
      return;
    }

    capture(EVENTS.onboardingCompleted, { school: result.school, term: result.term });
    router.replace("/dashboard");
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 max-w-[24rem]" noValidate>
      <div>
        <label htmlFor="school" className="text-[0.875rem] text-ink">
          School
        </label>
        <select
          id="school"
          name="school"
          defaultValue={school}
          required
          className="mt-1.5 w-full rounded-sm border border-rule bg-paper-raised px-3 py-2.5 text-[0.9375rem] text-ink"
        >
          {SCHOOLS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-5">
        <label htmlFor="term" className="text-[0.875rem] text-ink">
          Term
        </label>
        <select
          id="term"
          name="term"
          defaultValue={term}
          required
          className="mt-1.5 w-full rounded-sm border border-rule bg-paper-raised px-3 py-2.5 text-[0.9375rem] text-ink"
        >
          {choices.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-[0.875rem] text-load">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-7 rounded-sm bg-ink px-4 py-2.5 font-display text-[0.9375rem] font-medium text-paper transition-colors hover:bg-ink-soft disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save and continue"}
      </button>
    </form>
  );
}
