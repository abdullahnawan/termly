import Link from "next/link";
import { redirect } from "next/navigation";

import { CalendarFeed } from "@/components/CalendarFeed";
import { env } from "@/lib/env";
import { one } from "@/lib/one";
import {
  currentAcademicTerm,
  onboardingDone,
  schoolLabel,
  termLabel,
} from "@/lib/profile";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata = { title: "Your term — Termly" };

// All of this is the signed-in user's own data, so there's no shell worth
// prerendering. Wrapping it in Suspense would just flash.
export const instant = false;

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "ready to read";
    case "parsed":
      return "needs review";
    case "failed":
      return "couldn't read";
    case "confirmed":
      return "confirmed";
    default:
      return status;
  }
}

/**
 * Not much here yet. Once Syllabus Sync lands this becomes the next 14 days,
 * crunch weeks and recent mistakes.
 */
export default async function DashboardPage() {
  const user = await getUser();

  // proxy.ts already covers this. Here for the type narrowing, mostly.
  if (!user) redirect("/login?next=/dashboard");

  const supabase = await createClient();

  // Their own client, so RLS is what limits this to their row. The .eq() is
  // just to get a single result.
  const { data: profile } = await supabase
    .from("profiles")
    .select("school, program, term_sequence, daily_ai_cap")
    .eq("id", user.id)
    .maybeSingle();

  if (!onboardingDone(profile?.school, profile?.term_sequence)) {
    redirect("/onboarding");
  }

  const term = currentAcademicTerm(profile?.term_sequence ?? []);

  const { data: outlines } = await supabase
    .from("syllabi")
    .select("id, parse_status, created_at, courses(course_code, title, term)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const { data: calendarToken } = await supabase
    .from("calendar_tokens")
    .select("token")
    .eq("user_id", user.id)
    .maybeSingle();

  const termOutlines =
    outlines?.filter((row) => one(row.courses)?.term === term) ?? [];

  const feedUrl = calendarToken
    ? `${env.NEXT_PUBLIC_SITE_URL}/api/calendar/${calendarToken.token}.ics`
    : null;

  const name =
    (user.user_metadata?.full_name as string | undefined)?.split(" ")[0] ??
    user.email;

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
          {name ? `Hello, ${name}.` : "Your term"}
        </h1>
        <p className="mt-2.5 max-w-[56ch] text-[0.9375rem] leading-relaxed text-ink-soft">
          {termLabel(term)} at {schoolLabel(profile?.school)}.{" "}
          {termOutlines.length === 0
            ? "Nothing uploaded yet."
            : termOutlines.length === 1
              ? "One outline uploaded."
              : `${termOutlines.length} outlines uploaded.`}
        </p>

        <dl className="mt-8 grid max-w-[34rem] grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-rule pt-4 text-[0.875rem]">
          <dt className="text-ink-faint">Signed in as</dt>
          <dd className="text-ink">{user.email}</dd>

          <dt className="text-ink-faint">School</dt>
          <dd className="text-ink">{schoolLabel(profile?.school)}</dd>

          <dt className="text-ink-faint">Term</dt>
          <dd className="text-ink">
            {termLabel(term)}{" "}
            <Link
              href="/onboarding"
              className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
            >
              Change
            </Link>
          </dd>

          <dt className="text-ink-faint">Program</dt>
          <dd className="text-ink">
            {profile?.program ?? (
              <span className="text-ink-faint">not set yet</span>
            )}
          </dd>

          <dt className="text-ink-faint">Daily syllabus parses</dt>
          <dd className="tnum text-ink">{profile?.daily_ai_cap ?? 10}</dd>
        </dl>

        <section className="mt-10 border-t border-rule pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="font-display text-[1.125rem] font-medium text-ink">
                Syllabus Sync
              </h2>
              <p className="mt-0.5 text-[0.875rem] text-ink-soft">
                Upload an outline. Confirming the dates comes next.
              </p>
            </div>
            <Link
              href="/syllabus"
              className="rounded-sm bg-ink px-3.5 py-2 font-display text-[0.875rem] font-medium text-paper transition-colors hover:bg-ink-soft"
            >
              Upload outline
            </Link>
          </div>

          {termOutlines.length === 0 ? (
            <p className="mt-5 text-[0.875rem] text-ink-faint">
              No PDFs for {termLabel(term)} yet.
            </p>
          ) : (
            <ul className="mt-5 border-t border-rule-soft">
              {termOutlines.map((row) => {
                const course = one(row.courses);
                return (
                  <li
                    key={row.id}
                    className="flex flex-col gap-1 border-b border-rule-soft py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[0.9375rem] text-ink">
                        {course?.course_code ?? "Course"}
                      </p>
                      {course?.title && (
                        <p className="mt-0.5 text-[0.875rem] text-ink-soft">
                          {course.title}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-[0.8125rem] text-ink-faint">
                      {row.parse_status === "pending" ||
                      row.parse_status === "failed" ? (
                        <Link
                          href={`/syllabus/${row.id}`}
                          className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
                        >
                          {statusLabel(row.parse_status)}
                        </Link>
                      ) : row.parse_status === "parsed" ? (
                        <Link
                          href={`/syllabus/${row.id}/review`}
                          className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
                        >
                          {statusLabel(row.parse_status)}
                        </Link>
                      ) : (
                        statusLabel(row.parse_status)
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {feedUrl && <CalendarFeed feedUrl={feedUrl} />}
      </main>
    </div>
  );
}
