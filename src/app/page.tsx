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

        {/* --------------------------------------------------- checkmywork */}
        <Feature
          name="CheckMyWork"
          lede="Photograph a problem you have already worked through. Termly finds the first step that goes wrong."
        >
          <ol className="space-y-0 text-[0.875rem]">
            {[
              { step: "ΣF = ma", state: "ok" as const },
              { step: "a = 9.8 / 2", state: "wrong" as const },
              { step: "—", state: "stopped" as const },
            ].map((row, i) => (
              <li
                key={i}
                className={`flex gap-3 border-l-2 py-2 pl-3 ${
                  row.state === "wrong"
                    ? "border-load bg-load-wash/50"
                    : "border-rule-soft"
                }`}
              >
                <span className="tnum pt-px text-[0.75rem] text-ink-faint">
                  {i + 1}
                </span>
                {row.state === "stopped" ? (
                  <span className="text-ink-faint">
                    Termly stops here. It will not finish the problem for you.
                  </span>
                ) : (
                  <span className={row.state === "wrong" ? "text-ink" : "text-ink-soft"}>
                    {row.step}
                  </span>
                )}
              </li>
            ))}
          </ol>

          <div className="mt-3 border-l-2 border-load bg-load-wash/50 py-2 pl-3 text-[0.875rem]">
            <p className="text-ink">
              You divided by mass, but the net force here is not just gravity.
            </p>
            <p className="mt-1 text-ink-soft">
              Redraw the free-body diagram and include friction.
            </p>
          </div>

          <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-soft">
            It won’t give you the answer. That’s enforced in the prompt, in
            the response format, and by a guard that strips anything past the
            wrong step, which is what makes it safe to use under an academic
            integrity policy. Every answer shows how sure it is and tells you
            to check with your TA.
          </p>
        </Feature>

        {/* ---------------------------------------------------- pathplanner */}
        <Feature
          name="PathPlanner"
          lede="Your degree as a prerequisite graph, planned around co-op work terms."
        >
          <PrereqSketch />
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-soft">
            It catches the course you can’t take because a prereq slipped,
            and the one that’s only offered in a term you’ll be away on co-op.
            Those are the ones you find out about too late.
          </p>
        </Feature>

        {/* --------------------------------------------------------- closing */}
        <section className="border-t border-rule py-12 sm:py-16">
          <h2 className="max-w-[30ch] font-display text-[1.5rem] font-semibold leading-tight text-ink sm:text-[1.875rem]">
            One login, one dataset, so it can connect things up.
          </h2>
          <p className="mt-4 max-w-[58ch] text-[1rem] leading-relaxed text-ink-soft">
            Because all three write to the same place, Termly can eventually
            tell you something none of them could on their own: your thermo
            midterm is in nine days and you’ve missed the same step four
            times.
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

/** Four courses, one blocked, one clashing with a work term. */
function PrereqSketch() {
  return (
    <svg
      viewBox="0 0 440 150"
      className="h-auto w-full"
      role="img"
      aria-label="ENGG*1500 unlocks ENGG*2120, which unlocks ENGG*3240. MATH*2270 is only offered in a term spent on work term."
    >
      <defs>
        <marker
          id="arrow"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0,1 L7,4 L0,7 Z" fill="#7d9391" />
        </marker>
      </defs>

      <g stroke="#7d9391" strokeWidth="1.25" markerEnd="url(#arrow)" fill="none">
        <path d="M96,36 H146" />
        <path d="M250,36 H300" />
        <path d="M173,56 V96 H300" />
      </g>

      <Node x={8} y={22} label="ENGG*1500" state="done" />
      <Node x={150} y={22} label="ENGG*2120" state="now" />
      <Node x={304} y={22} label="ENGG*3240" state="open" />
      <Node x={304} y={82} label="MATH*2270" state="blocked" />

      <text x={304} y={128} fontSize="9.5" fill="#b4791a">
        fall only, and you&apos;re on co-op
      </text>
    </svg>
  );
}

function Node({
  x,
  y,
  label,
  state,
}: {
  x: number;
  y: number;
  label: string;
  state: "done" | "now" | "open" | "blocked";
}) {
  const fill = {
    done: "#dde8ea",
    now: "#3f6f7a",
    open: "#fbfcfa",
    blocked: "#f3e6cd",
  }[state];

  const stroke = {
    done: "#3f6f7a",
    now: "#3f6f7a",
    open: "#c9d3ce",
    blocked: "#b4791a",
  }[state];

  const text = state === "now" ? "#f4f6f3" : "#102a2e";

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={88}
        height={28}
        rx={2}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.25}
        strokeDasharray={state === "open" ? "3 2" : undefined}
      />
      <text
        x={x + 44}
        y={y + 18}
        fontSize="10.5"
        textAnchor="middle"
        fill={text}
        fontWeight={state === "now" ? 600 : 400}
      >
        {label}
      </text>
    </g>
  );
}
