import { defineConfig } from "vitest/config";

export default defineConfig({
  // Resolves the "@/..." aliases from tsconfig.json. Native to Vite now, so no
  // vite-tsconfig-paths plugin is needed.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    // The RLS suite talks to a real Supabase project over the network, so the
    // default 5s timeout is too tight.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
