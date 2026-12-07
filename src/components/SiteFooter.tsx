import Link from "next/link";

const LINK =
  "underline decoration-rule underline-offset-4 hover:decoration-cool";

export function SiteFooter({ note }: { note?: string }) {
  return (
    <footer className="border-t border-rule-soft">
      <div className="mx-auto flex max-w-[64rem] flex-col gap-3 px-4 py-5 text-[0.8125rem] text-ink-faint sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{note ?? "Termly — course outlines in, deadlines in your calendar."}</p>
        <nav
          aria-label="Legal"
          className="flex flex-wrap gap-x-4 gap-y-1 text-cool"
        >
          <Link href="/privacy" className={LINK}>
            Privacy
          </Link>
          <Link href="/terms" className={LINK}>
            Terms
          </Link>
          <Link href="/support" className={LINK}>
            Support
          </Link>
        </nav>
      </div>
    </footer>
  );
}
