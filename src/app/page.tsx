import Link from "next/link";
import { Suspense } from "react";

import { TermGrid } from "@/components/TermGrid";
import { WaitlistForm } from "@/components/WaitlistForm";
import { getUser } from "@/lib/supabase/server";

/**
 * Static page. Checking who's signed in needs cookies(), so that one nav link
 * streams in separately instead of making the whole page render per request.
 */
export default function LandingPage() {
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
          <nav className="text-[0.875rem]">
            <Suspense fallback={<SignInLink />}>
              <AuthLink />
            </Suspense>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[64rem] flex-1 px-4 sm:px-6">
        {/* ------------------------------------------------------------- hero */}
        <section className="pb-12 pt-10 sm:pb-16 sm:pt-14">
          <h1 className="max-w-[26ch] font-display text-[2.25rem] font-semibold leading-[1.05] tracking-tight text-ink sm:text-[3.25rem]">
            Every deadline in your term, without typing one in.
          </h1>

          <p className="mt-5 max-w-[56ch] text-[1.0625rem] leading-relaxed text-ink-soft">
            Upload your course outlines. Termly pulls out every assessment,
            when it’s due and what it’s worth. You check it over, then the
            whole term goes into whatever calendar you already use.
          </p>

          <div className="mt-7">
            <WaitlistForm source="hero" />
            <p className="mt-2.5 text-[0.8125rem] text-ink-faint">
              Guelph first. Tell us your school when you sign up and we’ll know
              where to go next.
            </p>
          </div>

          <div className="mt-11 sm:mt-14">
            <TermGrid />
          </div>
        </section>

        {/* -------------------------------------------------- syllabus sync */}
        <Feature
          name="Syllabus Sync"
          lede="A course outline is a table of dates and weights wrapped in eleven pages of policy. Termly pulls out the table."
        >
          <table className="w-full border-collapse text-left text-[0.875rem]">
            <caption className="sr-only">
              Assessments extracted from a course outline, awaiting review
            </caption>
            <thead>
              <tr className="border-b border-rule text-[0.75rem] text-ink-faint">
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  Assessment
                </th>
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  Due
                </th>
                <th scope="col" className="py-1.5 text-right font-medium">
                  Weight
                </th>
              </tr>
            </thead>
            <tbody className="text-ink">
              {[
                { name: "Quiz 1", due: "Fri 23 Jan", weight: "10%" },
                { name: "Midterm", due: "Thu 26 Feb", weight: "25%" },
                { name: "Lab report", due: "Mon 16 Mar", weight: "15%" },
                { name: "Final exam", due: null, weight: "50%" },
              ].map((row) => (
                <tr key={row.name} className="border-b border-rule-soft">
                  <td className="py-2 pr-3">{row.name}</td>
                  <td className="py-2 pr-3">
                    {row.due ?? (
                      <span className="text-load">
                        no date given — you add it
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right tnum">{row.weight}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-soft">
            If the outline just says “during the exam period”, it leaves the
            date blank instead of making one up. Nothing reaches your calendar
            until you’ve looked at it.
          </p>
        </Feature>

        {/* --------------------------------------------------------- closing */}
        <section className="border-t border-rule py-12 sm:py-16">
          <h2 className="max-w-[30ch] font-display text-[1.5rem] font-semibold leading-tight text-ink sm:text-[1.875rem]">
            It goes in the calendar you already use.
          </h2>
          <p className="mt-4 max-w-[58ch] text-[1rem] leading-relaxed text-ink-soft">
            Once you’ve confirmed the table, every deadline is written into
            your Google Calendar — or handed to you as a feed URL for Outlook
            and Apple. Set up once, in the place you already check.
          </p>
          <div className="mt-7">
            <WaitlistForm source="footer" />
          </div>
        </section>
      </main>

      <footer className="border-t border-rule-soft">
        <div className="mx-auto flex max-w-[64rem] flex-col gap-1.5 px-4 py-5 text-[0.8125rem] text-ink-faint sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            Being built in the open — sign-in and the waitlist are live.
            Syllabus Sync is next.
          </p>
          <p>Guelph, Ontario</p>
        </div>
      </footer>
    </div>
  );
}

const NAV_LINK =
  "text-cool underline decoration-rule underline-offset-4 hover:decoration-cool";

/** Shown while the session loads, and kept if nobody's signed in. */
function SignInLink() {
  return (
    <Link href="/login" className={NAV_LINK}>
      Sign in
    </Link>
  );
}

async function AuthLink() {
  const user = await getUser();
  if (!user) return <SignInLink />;

  return (
    <Link href="/dashboard" className={NAV_LINK}>
      Your term
    </Link>
  );
}

function Feature({
  name,
  lede,
  children,
}: {
  name: string;
  lede: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-rule py-10 sm:py-14">
      <div className="grid gap-7 sm:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] sm:gap-10">
        <div>
          <h2 className="font-display text-[1.375rem] font-semibold leading-tight text-ink">
            {name}
          </h2>
          <p className="mt-2.5 max-w-[38ch] text-[0.9375rem] leading-relaxed text-ink-soft">
            {lede}
          </p>
        </div>
        <div className="min-w-0 rounded-sm border border-rule bg-paper-raised p-3 sm:p-4">
          {children}
        </div>
      </div>
    </section>
  );
}
