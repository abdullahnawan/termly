import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Where Google sends the student back to.
 *
 * Google itself is configured to return to Supabase
 * (https://<ref>.supabase.co/auth/v1/callback); Supabase then forwards here
 * with a one-time code, which we trade for a session cookie.
 *
 * No profile provisioning happens here: the on_auth_user_created trigger
 * created the profile row and the calendar token the instant the auth user
 * appeared, so there is no window in which a signed-in user has no profile.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  if (error) {
    const url = new URL("/login", origin);
    url.searchParams.set("error", errorDescription ?? error);
    return NextResponse.redirect(url);
  }

  if (!code) {
    const url = new URL("/login", origin);
    url.searchParams.set("error", "No sign-in code was returned.");
    return NextResponse.redirect(url);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    const url = new URL("/login", origin);
    url.searchParams.set("error", exchangeError.message);
    return NextResponse.redirect(url);
  }

  return NextResponse.redirect(new URL(safeNext(searchParams.get("next")), origin));
}

/**
 * `next` arrives in a URL the user can edit, so it is never trusted as given.
 * Only a single-slash-prefixed relative path is allowed: "//evil.com" and
 * "https://evil.com" are both absolute to a browser and would turn this
 * callback into an open redirect.
 */
function safeNext(next: string | null): string {
  if (!next) return "/dashboard";
  if (!next.startsWith("/")) return "/dashboard";
  if (next.startsWith("//")) return "/dashboard";
  return next;
}
