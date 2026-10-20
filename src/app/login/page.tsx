import Link from "next/link";
import { Suspense } from "react";

import { GoogleSignInButton } from "@/components/GoogleSignInButton";

export const metadata = { title: "Sign in — Termly" };

/**
 * The shell here is URL-independent, so it prerenders. `next` and `error` come
 * from searchParams, which is request-time data as of Next 16 — reading it in
 * the page body would tie the whole route to one URL, so the promise is passed
 * to a child inside <Suspense> instead.
 *
 * Signed-in students never reach this page: proxy.ts redirects them to the
 * dashboard first.
 */
export default function LoginPage(props: PageProps<"/login">) {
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

      <main className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center px-4 py-12">
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">
          Sign in to Termly
        </h1>
        <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-ink-soft">
          Google only, for now. Use the account you want your course calendar
          attached to.
        </p>

        <Suspense fallback={<SignInArea />}>
          <SignInAreaFromUrl searchParams={props.searchParams} />
        </Suspense>

        <p className="mt-5 text-[0.8125rem] leading-relaxed text-ink-faint">
          Termly reads your name and email address. It never reads your mail,
          your files or your calendar.
        </p>
      </main>
    </div>
  );
}

/** Rendered while the URL is still being read, and whenever it carries nothing. */
function SignInArea({ next, error }: { next?: string; error?: string }) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="mt-5 border-l-2 border-load bg-load-wash/50 px-3 py-2.5 text-[0.875rem] text-ink"
        >
          {error}
        </p>
      )}
      <div className="mt-7">
        <GoogleSignInButton next={next} />
      </div>
    </>
  );
}

async function SignInAreaFromUrl({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const params = await searchParams;

  return (
    <SignInArea
      next={typeof params.next === "string" ? params.next : undefined}
      error={typeof params.error === "string" ? params.error : undefined}
    />
  );
}
