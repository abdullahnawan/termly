import type { Metadata } from "next";
import Link from "next/link";

import { LegalShell } from "@/components/LegalShell";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";

export const metadata: Metadata = {
  title: "Support — Termly",
  description: "How to get help with Termly.",
};

export default function SupportPage() {
  return (
    <LegalShell title="Support" updated="December 6, 2026">
      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Email
        </h2>
        <p>
          Write to{" "}
          <a
            href={SUPPORT_MAILTO}
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            {SUPPORT_EMAIL}
          </a>
          . Include your Google account email and what you were trying to do
          (upload, review, calendar, delete data). Replies may take a few
          days — this is a solo student project.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Common fixes
        </h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Calendar not updating: confirm the outline on the review screen,
            then check the Termly calendar in Google or refresh your .ics
            subscription.
          </li>
          <li>
            Google “unverified app” warning: expected until Google finishes
            OAuth verification. You can continue for a private beta, or use
            the .ics feed instead.
          </li>
          <li>
            Want everything gone: sign in, open the dashboard, and use{" "}
            <strong className="font-medium text-ink">Delete my data</strong>.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-[1.125rem] font-medium text-ink">
          Policies
        </h2>
        <p>
          <Link
            href="/privacy"
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            Privacy
          </Link>
          {" · "}
          <Link
            href="/terms"
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            Terms
          </Link>
        </p>
      </section>
    </LegalShell>
  );
}
