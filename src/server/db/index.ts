import "server-only";
import { join } from "node:path";
import { appMode, databaseUrl, need } from "../env";
import type { Database } from "./types";

export * from "./types";

// Survives hot reload: PGlite allows only one open handle per data directory.
const g = globalThis as unknown as { __clockedOutDb?: Promise<Database> };

export function db(): Promise<Database> {
  g.__clockedOutDb ??= open().catch((e) => {
    g.__clockedOutDb = undefined;
    throw e;
  });
  return g.__clockedOutDb;
}

async function open(): Promise<Database> {
  if (appMode() === "local") {
    const { openPglite } = await import("./pglite");
    const dir = process.env.LOCAL_DATA_DIR || join(/* turbopackIgnore: true */ process.cwd(), ".local-data", "pg");
    return openPglite(dir);
  }
  const { openPostgres } = await import("./postgres");
  return openPostgres(need(databaseUrl(), "DATABASE_URL"));
}
