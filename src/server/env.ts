import "server-only";

export type AppMode = "local" | "live";

/**
 * Local mode must be asked for. A deployment that is missing its database
 * settings fails loudly instead of quietly serving development data.
 */
export function appMode(): AppMode {
  if (process.env.APP_MODE === "local") {
    if (process.env.VERCEL) {
      throw new Error("APP_MODE=local is not allowed on Vercel. Configure Supabase instead.");
    }
    return "local";
  }
  if (process.env.APP_MODE && process.env.APP_MODE !== "live") {
    throw new Error(`Unknown APP_MODE "${process.env.APP_MODE}". Use "local" or "live".`);
  }
  if (!process.env.APP_MODE && process.env.NODE_ENV === "development" && !process.env.DATABASE_URL) {
    return "local";
  }
  return "live";
}

export const isLocal = () => appMode() === "local";

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return v;
}

export function dailySecret(): string {
  if (isLocal()) return process.env.DAILY_SEED_SECRET || "local-development-only-seed-secret";
  return requireEnv("DAILY_SEED_SECRET");
}
