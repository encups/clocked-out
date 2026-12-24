import { afterEach, expect, it, vi } from "vitest";
import { connection } from "@/server/db/connection.mjs";
import { appMode, dailySecret, databaseUrl, isConfigured, siteUrl } from "@/server/env";

const NAMES = ["APP_MODE", "VERCEL", "DATABASE_URL", "POSTGRES_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY",
  "DAILY_SEED_SECRET", "NEXT_PUBLIC_SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL"];
const env = (set: Record<string, string>) => { for (const n of NAMES) vi.stubEnv(n, set[n] ?? ""); };
afterEach(() => vi.unstubAllEnvs());

it("never runs local mode on Vercel, and knows when it isn't set up", () => {
  env({ VERCEL: "1", APP_MODE: "local" });
  expect(appMode()).toBe("live"); expect(isConfigured()).toBe(false);
  expect(() => dailySecret()).toThrow(/DAILY_SEED_SECRET/);
});
it("accepts the names Vercel's Supabase integration creates, and prefers ours", () => {
  env({ VERCEL: "1", POSTGRES_URL: "p", SUPABASE_URL: "u", SUPABASE_PUBLISHABLE_KEY: "k", SUPABASE_SECRET_KEY: "s", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" });
  expect(isConfigured()).toBe(true); expect(siteUrl()).toBe("https://x.vercel.app");
  const derived = dailySecret(); expect(derived).toMatch(/^[0-9a-f]{64}$/); expect(derived).not.toContain("s".repeat(2));
  vi.stubEnv("DATABASE_URL", "mine"); expect(databaseUrl()).toBe("mine");
  vi.stubEnv("DAILY_SEED_SECRET", "own"); expect(dailySecret()).toBe("own");
});
it("always encrypts hosted databases and keeps strict checking when asked", () => {
  expect(connection("postgres://u:p%40@db.example.com:6543/postgres?sslmode=require&supa=x")).toEqual({ connectionString: "postgres://u:p%40@db.example.com:6543/postgres", ssl: { rejectUnauthorized: false } });
  expect(connection("postgres://u:p@db.example.com/postgres").ssl).toBeTruthy();
  expect(connection("postgres://u:p@localhost/x").ssl).toBeUndefined();
  expect(connection("postgres://u:p@db.example.com/x?sslmode=verify-full")).toEqual({ connectionString: "postgres://u:p@db.example.com/x?sslmode=verify-full" });
});
