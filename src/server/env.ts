import "server-only";
import { createHmac } from "node:crypto";

export type AppMode = "local" | "live";

/**
 * Local mode must be asked for, and is ignored on Vercel. A live deployment without
 * settings runs in preview: pages that need no data work, the rest say they're closed.
 * It never serves development data.
 */
export function appMode(): AppMode {
  const mode = process.env.APP_MODE;
  if (mode && mode !== "local" && mode !== "live") throw new Error(`Unknown APP_MODE "${mode}". Use "local" or "live".`);
  if (process.env.VERCEL) return "live";
  if (mode) return mode as AppMode;
  return process.env.NODE_ENV === "development" && !databaseUrl() ? "local" : "live";
}
export const isLocal = () => appMode() === "local";

/** Our names first, then the ones Vercel's Supabase integration creates. Empty counts as missing. */
const first = (...names: string[]) => names.map((n) => process.env[n]?.trim()).find(Boolean);
export const databaseUrl = () => first("DATABASE_URL", "POSTGRES_URL");
export const supabaseUrl = () => first("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
export const supabaseKey = () => first("NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
export const serviceKey = () => first("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY");

/** Whether the settings exist. `online()` in health.ts also checks that they work. */
export const isConfigured = () => isLocal() || !!(databaseUrl() && supabaseUrl() && supabaseKey());

export function siteUrl(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return first("NEXT_PUBLIC_SITE_URL")?.replace(/\/$/, "") ?? (host ? `https://${host}` : "http://localhost:3000");
}
export function need(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return value;
}
export const requireEnv = (name: string) => need(first(name), name);

/** Any server-only secret will do: it only has to be unguessable. Stored days never change. */
export function dailySecret(): string {
  const own = first("DAILY_SEED_SECRET");
  if (own) return own;
  if (isLocal()) return "local-development-only-seed-secret";
  return createHmac("sha256", need(serviceKey() ?? databaseUrl(), "DAILY_SEED_SECRET")).update("daily-seed").digest("hex");
}
