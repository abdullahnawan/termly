import type { Metadata } from "next";
import Link from "next/link";

import { LegalShell } from "@/components/LegalShell";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";

export const metadata: Metadata = {
  title: "Terms — Termly",
  description: "Terms of use for Termly Syllabus Sync.",
};

export default function TermsPage() {
  return (
    <LegalShell title="Terms of use" updated="December 6, 2026">
      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          The service
        </h2>
        <p>
          Termly helps you extract assessment dates and weights from course
          outline PDFs, confirm them, and put them on a calendar. It is
          provided as-is for students. It is not an official university
          system and does not replace your registrar, LMS, or instructor.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Your responsibility
        </h2>
        <p>
          You must review every extracted date before confirming. A wrong
          date that reaches your calendar can cause a missed assessment.
          Vague dates (for example “Week 7” or “TBA”) may be left blank on
          purpose. You are responsible for verifying deadlines against the
          official outline and any later updates from your instructor.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Accounts
        </h2>
        <p>
          Sign-in is through Google. Keep your Google account secure. You may
          delete your Termly data at any time from the dashboard. See the{" "}
          <Link
            href="/privacy"
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            privacy policy
          </Link>{" "}
          for what that removes.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Acceptable use
        </h2>
        <p>
          Upload only outlines you are allowed to use for your own courses.
          Do not attempt to break into other students’ accounts, abuse the
          parse limits, or use Termly to harass anyone. We may suspend abuse.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Calendars
        </h2>
        <p>
          With your consent, Termly creates a separate Google calendar named
          “Termly” and writes confirmed events there. It does not edit your
          other calendars. You can also subscribe via an .ics feed. Calendar
          sync can fail (missing consent, revoked access, Google outages);
          the .ics feed remains available when the feed token exists.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Availability
        </h2>
        <p>
          Termly is a student project in active development. Features may
          change, and we do not guarantee uptime or that every outline format
          will parse perfectly. We are not liable for missed deadlines,
          academic outcomes, or damages arising from use of the service.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Contact
        </h2>
        <p>
          Questions:{" "}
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
