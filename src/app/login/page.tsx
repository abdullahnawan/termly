import Link from "next/link";
import { Suspense } from "react";

import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata = { title: "Sign in — Termly" };

/**
 * Everything but the two query params is the same for every visitor, so the
 * page prerenders and the searchParams promise gets handed to a child inside
 * Suspense. Reading it up here would tie the whole route to one URL.
 *
 * Signed-in users never get here; proxy.ts sends them to the dashboard.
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
          Google only for now. Pick the account you want your course calendar
          attached to.
        </p>

        <Suspense fallback={<SignInArea />}>
          <SignInAreaFromUrl searchParams={props.searchParams} />
        </Suspense>

        <p className="mt-5 text-[0.8125rem] leading-relaxed text-ink-faint">
          Termly gets your name, email, and permission to create a separate
          “Termly” calendar for confirmed deadlines. It can’t read your mail,
          your files, or your existing calendars. By continuing you agree to
          the{" "}
          <Link
            href="/terms"
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            terms
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className="text-cool underline decoration-rule underline-offset-4 hover:decoration-cool"
          >
            privacy policy
          </Link>
          .
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}

/** Also the fallback, since a plain /login has neither param. */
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
