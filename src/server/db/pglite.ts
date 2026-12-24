import { PGlite, types } from "@electric-sql/pglite";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Database, Row, Sql } from "./types";

const root = () => join(/* turbopackIgnore: true */ process.cwd(), "supabase");

/**
 * Real Postgres compiled to WASM, running the same migrations as production.
 * Pass a directory to persist, or nothing for an in-memory database (tests).
 */
export async function openPglite(dataDir?: string): Promise<Database> {
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const pg = new PGlite({
    dataDir,
    // Match node-postgres: int8 as number, dates and timestamps as strings.
    parsers: {
      [types.INT8]: (v: string) => Number(v),
      [types.NUMERIC]: (v: string) => Number(v),
      [types.DATE]: (v: string) => v,
      [types.TIMESTAMPTZ]: (v: string) => new Date(v).toISOString(),
    },
  });
  await pg.waitReady;
  await pg.exec("set time zone 'UTC'");
  await migrate(pg);
  const wrap = (q: Pick<PGlite, "query">): Sql => ({
    query: async <T = Row>(text: string, params: unknown[] = []) =>
      (await q.query<T>(text, params as never[])).rows,
  });
  return {
    driver: "pglite",
    ...wrap(pg),
    transaction: (fn) => pg.transaction((tx) => fn(wrap(tx as unknown as PGlite))),
    close: () => pg.close(),
  };
}

async function migrate(pg: PGlite) {
  await pg.exec("create schema if not exists local_dev; create table if not exists local_dev.migrations (name text primary key)");
  const done = new Set((await pg.query<{ name: string }>("select name from local_dev.migrations")).rows.map((r) => r.name));
  const files = [
    ["bootstrap", join(root(), "local", "bootstrap.sql")],
    ...readdirSync(join(root(), "migrations")).filter((f) => f.endsWith(".sql")).sort()
      .map((f) => [f, join(root(), "migrations", f)]),
  ];
  for (const [name, path] of files) {
    if (done.has(name)) continue;
    await pg.transaction(async (tx) => {
      await tx.exec(readFileSync(path, "utf8"));
      await tx.query("insert into local_dev.migrations values ($1)", [name]);
    });
  }
}
