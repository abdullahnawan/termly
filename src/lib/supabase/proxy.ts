import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/** Signed-in users are bounced away from these. */
const AUTH_ROUTES = ["/login"];

/** Signed-out users are bounced away from these. */
const PROTECTED_ROUTES = ["/dashboard", "/onboarding", "/syllabus", "/check", "/path"];

function matches(pathname: string, routes: string[]) {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Refreshes the auth cookie and keeps signed-out users out of the app.
 *
 * Careful with the response object here. The refreshed cookies live on the
 * one `setAll` rebuilt, so that's the one to return. Build a fresh
 * NextResponse instead and the cookies vanish, and the user gets logged out
 * on their next click. Same reason redirects have to copy them across.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // This call is what actually triggers the refresh that setAll catches.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  /** Redirect, carrying the refreshed auth cookies across. */
  const redirectWithSession = (url: URL) => {
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return redirect;
  };

  const target = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    return url;
  };

  if (!user && matches(pathname, PROTECTED_ROUTES)) {
    const url = target("/login");
    // Remember where they were headed so sign-in can return them there.
    url.searchParams.set("next", `${pathname}${search}`);
    return redirectWithSession(url);
  }

  if (user && matches(pathname, AUTH_ROUTES)) {
    return redirectWithSession(target("/dashboard"));
  }

  return response;
}
