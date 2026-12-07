import Link from "next/link";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/SiteFooter";

export function LegalShell({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-rule-soft">
        <div className="mx-auto max-w-[64rem] px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="font-display text-[1.125rem] font-semibold tracking-tight text-ink"
          >
            Termly
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[40rem] flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">
          {title}
        </h1>
        <p className="mt-2 text-[0.8125rem] text-ink-faint">
          Last updated {updated}
        </p>
        <div className="legal-prose mt-8 space-y-6 text-[0.9375rem] leading-relaxed text-ink-soft">
          {children}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
