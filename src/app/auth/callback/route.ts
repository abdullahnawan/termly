import { NextResponse } from "next/server";

import { saveGoogleTokensFromSession } from "@/lib/google/tokens";
import { createClient } from "@/lib/supabase/server";

/**
 * Where sign-in lands. Google goes back to Supabase, Supabase forwards here
 * with a one-time code, and we swap it for a session cookie.
 *
 * Supabase only surfaces `provider_token` / `provider_refresh_token` on this
 * exchange. Capture and encrypt them here — Google is not refreshed for us.
 *
 * Nothing sets up the profile here. A trigger does that the moment the auth
 * user is created, so there's never a signed-in user without one.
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
  const { data, error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    const url = new URL("/login", origin);
    url.searchParams.set("error", exchangeError.message);
    return NextResponse.redirect(url);
  }

  const session = data.session;
  if (session?.user) {
    try {
      await saveGoogleTokensFromSession({
        userId: session.user.id,
        accessToken: session.provider_token,
        refreshToken: session.provider_refresh_token,
      });
    } catch (tokenError) {
      // Sign-in still succeeds; Google write path and .ics cover the gap.
      console.error("google token capture failed", tokenError);
    }
  }

  return NextResponse.redirect(new URL(safeNext(searchParams.get("next")), origin));
}

/**
 * `next` comes out of a URL anyone can edit, so only allow a relative path.
 * Browsers treat "//evil.com" as absolute, same as "https://evil.com", and
 * either one turns this into an open redirect.
 */
function safeNext(next: string | null): string {
  if (!next) return "/dashboard";
  if (!next.startsWith("/")) return "/dashboard";
  if (next.startsWith("//")) return "/dashboard";
  return next;
}
