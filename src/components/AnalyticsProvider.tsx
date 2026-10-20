"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";

import { capturePageview, initAnalytics } from "@/lib/analytics/posthog";

/**
 * Starts analytics and records a pageview on every route change.
 *
 * With no PostHog key configured, every call inside is a no-op, so this is
 * safe to mount unconditionally.
 */
function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    initAnalytics();
  }, []);

  useEffect(() => {
    const query = searchParams.toString();
    capturePageview(query ? `${pathname}?${query}` : pathname);
  }, [pathname, searchParams]);

  return null;
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {/* useSearchParams needs a Suspense boundary or it opts the whole route
          out of static rendering. */}
      <Suspense fallback={null}>
        <PageviewTracker />
      </Suspense>
      {children}
    </>
  );
}
