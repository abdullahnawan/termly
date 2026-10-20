import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/** Signed-in users are bounced away from these. */
const AUTH_ROUTES = ["/login"];

/** Signed-out users are bounced away from these. */
const PROTECTED_ROUTES = ["/dashboard", "/syllabus", "/check", "/path"];

function matches(pathname: string, routes: string[]) {
  return routes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Refreshes the Supabase auth cookie and enforces the signed-in boundary.
 *
 * Called from src/proxy.ts on every matched request. Two details are easy to
 * get wrong and both silently break sessions:
 *
 *  - The response that carries the refreshed cookies is the one that must be
 *    returned. Building a fresh NextResponse instead drops them and the user
 *    is logged out on the next navigation.
 *  - On a redirect, those cookies have to be copied onto the redirect response
 *    for the same reason.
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

  // getUser(), not getSession(): this verifies the token with the auth server
  // rather than trusting the cookie's claims, and it is also what triggers the
  // refresh whose cookies the setAll above captures.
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
