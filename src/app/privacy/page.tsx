import type { Metadata } from "next";

import { LegalShell } from "@/components/LegalShell";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";

export const metadata: Metadata = {
  title: "Privacy — Termly",
  description: "What Termly collects, why, and how to delete it.",
};

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy" updated="December 6, 2026">
      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Who we are
        </h2>
        <p>
          Termly (“we”) is a student-built course outline tool. This policy
          covers the web app at termly-beige.vercel.app and any custom domain
          that replaces it. Questions:{" "}
          <a
            href={SUPPORT_MAILTO}
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          What we collect
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <span className="text-ink">Account.</span> Name and email from
            Google when you sign in.
          </li>
          <li>
            <span className="text-ink">Profile.</span> School, program, and
            term sequence you enter during onboarding.
          </li>
          <li>
            <span className="text-ink">Course outlines.</span> PDF files you
            upload, plus the assessments Termly extracts or you confirm
            (names, types, due dates, weights, source quotes, optional grades).
          </li>
          <li>
            <span className="text-ink">Corrections.</span> Edits you make on
            the review screen, stored as before/after examples so the parser
            can improve.
          </li>
          <li>
            <span className="text-ink">Calendar.</span> Encrypted Google
            refresh tokens so Termly can create a separate “Termly” calendar
            and write confirmed deadlines. We also store a secret URL token for
            the optional .ics feed.
          </li>
          <li>
            <span className="text-ink">Usage.</span> Daily parse counts and
            parse/accuracy logs needed to run the product. If PostHog is
            configured, product analytics (sign-in, uploads, confirms) without
            selling personal data.
          </li>
          <li>
            <span className="text-ink">Waitlist.</span> Email addresses
            submitted on the landing page before or without an account.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Shared outlines
        </h2>
        <p>
          When you confirm a course, Termly may publish an anonymized copy of
          that assessment list (no grades, no user id) so classmates at the
          same school can import it. That shared row is not deleted when you
          erase your account, because other students may already rely on it.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          How we use it
        </h2>
        <p>
          Only to run Syllabus Sync: parse outlines, show a review screen,
          write confirmed deadlines to your Termly calendar or .ics feed, and
          improve extraction. We do not sell your data or use your outlines to
          train a third-party model.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Who processes it
        </h2>
        <p>
          Hosting and database: Vercel and Supabase. Sign-in and calendar
          writes: Google. Analytics (optional): PostHog. Each provider
          processes data under their own terms for the services we use.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Retention and deletion
        </h2>
        <p>
          Your account data stays until you delete it. On the dashboard,{" "}
          <strong className="font-medium text-ink">Delete my data</strong>{" "}
          removes your outline PDFs, courses, assessments, profile, calendar
          feed token, sealed Google tokens, and the Termly Google calendar
          Termly created, then deletes your sign-in. Waitlist emails matching
          your account email are removed too. Anonymized shared outlines may
          remain, as above.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Contact
        </h2>
        <p>
          Privacy requests:{" "}
          <a
            href={SUPPORT_MAILTO}
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalShell>
  );
}
