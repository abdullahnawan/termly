import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient, getUser } from "@/lib/supabase/server";

export const metadata = { title: "Your term — Termly" };

/**
 * Every part of this page is the signed-in student's own data, so there is no
 * URL-independent shell worth prerendering. Blocking is the honest choice here
 * rather than wrapping the whole body in a Suspense boundary that would only
 * ever flash.
 */
export const instant = false;

/**
 * The dashboard shell.
 *
 * Phase 1 proves the loop: sign in, a profile row exists, and the three
 * features are named but honestly marked as not built. The real dashboard
 * (next 14 days, crunch weeks, recent mistakes) arrives with the features
 * that feed it.
 */
export default async function DashboardPage() {
  const user = await getUser();

  // proxy.ts already guards this route; this is the belt to its braces, and it
  // also narrows the type.
  if (!user) redirect("/login?next=/dashboard");

  const supabase = await createClient();

  // Reading through the student's own client, so RLS is what scopes this to
  // their row -- not the filter below.
  const { data: profile } = await supabase
    .from("profiles")
    .select("school, program, daily_ai_cap")
    .eq("id", user.id)
    .maybeSingle();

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
          Your account is set up. There is nothing in your term yet because
          Syllabus Sync is still being built — it is the next thing to land.
        </p>

        <dl className="mt-8 grid max-w-[34rem] grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-rule pt-4 text-[0.875rem]">
          <dt className="text-ink-faint">Signed in as</dt>
          <dd className="text-ink">{user.email}</dd>

          <dt className="text-ink-faint">School</dt>
          <dd className="text-ink">
            {profile?.school ?? (
              <span className="text-ink-faint">not set yet</span>
            )}
          </dd>

          <dt className="text-ink-faint">Program</dt>
          <dd className="text-ink">
            {profile?.program ?? (
              <span className="text-ink-faint">not set yet</span>
            )}
          </dd>

          <dt className="text-ink-faint">Daily AI checks</dt>
          <dd className="tnum text-ink">{profile?.daily_ai_cap ?? 10}</dd>
        </dl>

        <ul className="mt-10 space-y-0 border-t border-rule">
          {[
            {
              name: "Syllabus Sync",
              detail: "Upload an outline, confirm the dates, subscribe to the feed.",
            },
            {
              name: "CheckMyWork",
              detail: "Photograph your work and find the first wrong step.",
            },
            {
              name: "PathPlanner",
              detail: "Your degree as a graph, planned around work terms.",
            },
          ].map((feature) => (
            <li
              key={feature.name}
              className="flex flex-col gap-1 border-b border-rule-soft py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <h2 className="font-display text-[1rem] font-medium text-ink">
                  {feature.name}
                </h2>
                <p className="mt-0.5 text-[0.875rem] text-ink-soft">
                  {feature.detail}
                </p>
              </div>
              <span className="shrink-0 text-[0.8125rem] text-ink-faint">
                not built yet
              </span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
