import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";

import { AnalyticsProvider } from "@/components/AnalyticsProvider";

import "./globals.css";

// One family, two widths: Plex was drawn for technical documentation, which is
// what a course outline is. Condensed carries the display sizes.
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const plexCondensed = IBM_Plex_Sans_Condensed({
  variable: "--font-plex-condensed",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Termly — every deadline in your term",
  description:
    "Upload a course outline and Termly pulls out every assessment, its due date and its weight, then puts the term in your calendar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plex.variable} ${plexCondensed.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <AnalyticsProvider>{children}</AnalyticsProvider>
      </body>
    </html>
  );
}
