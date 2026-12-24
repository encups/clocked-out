import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3210);
const external = process.env.E2E_BASE_URL;
/**
 * Runs against a production build in local mode with a throwaway database.
 * Set E2E_BASE_URL to use a server that is already running.
 */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: 45_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: external ?? `http://localhost:${port}`, trace: "retain-on-failure" },
  webServer: external ? undefined : [{
    command: "node scripts/e2e-server.mjs",
    url: `http://localhost:${port}/sign-in`,
    timeout: 180_000,
    env: { E2E_PORT: String(port) },
  }, {
    // The same build with no settings at all, as on a brand-new Vercel project.
    command: `node node_modules/next/dist/bin/next start -p ${port + 100}`,
    url: `http://localhost:${port + 100}/setup`,
    env: { VERCEL: "1", APP_MODE: "", DATABASE_URL: "", POSTGRES_URL: "", NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_URL: "" },
  }, {
    // Live sign-in against a stand-in for Supabase Auth. No database: only the email flow is under test.
    command: `node tests/e2e/auth-stub.mjs ${port + 201} & exec node node_modules/next/dist/bin/next start -p ${port + 200}`,
    url: `http://localhost:${port + 200}/sign-in`,
    env: { APP_MODE: "live", DATABASE_URL: "postgres://x:x@127.0.0.1:1/x", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${port + 201}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "stub" },
  }],
});
