// Creates or updates the live database's tables. Runs in every production deployment on
// Vercel (`vercel-build`), or by hand: DATABASE_URL=... npm run db:migrate
// Records what it applied in the Supabase CLI's own table, so both can be used.
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { connection } from "../src/server/db/connection.mjs";

const auto = process.argv.includes("--deploy");
const skip = (why) => { console.log(`Database setup skipped: ${why}`); process.exit(0); };
if (auto && process.env.VERCEL_ENV !== "production") skip("only production deployments change the database.");
const url = process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) { if (auto) skip("no database is connected yet. The site will run in preview."); console.error("Set DATABASE_URL first."); process.exit(1); }

const dir = new URL("../supabase/migrations/", import.meta.url);
let client;
try {
  client = new pg.Client({ ...connection(url), connectionTimeoutMillis: 15_000 });
  await client.connect();
} catch (e) {
  // The site still deploys, and its /setup page says what is wrong.
  if (auto) skip(`could not connect (${e.code ?? e.message}). Check the database settings.`);
  console.error(`Could not connect: ${e.message}`); process.exit(1);
}
try {
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(727274)"); // two deployments at once
  await client.query("create schema if not exists supabase_migrations");
  await client.query("create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)");
  const done = new Set((await client.query("select version from supabase_migrations.schema_migrations")).rows.map((r) => r.version));
  let n = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const [, version, name] = file.match(/^(\d+)_(.+)\.sql$/);
    if (done.has(version)) continue;
    console.log(`Applying ${file}`);
    await client.query(readFileSync(new URL(file, dir), "utf8"));
    await client.query("insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)", [version, name]);
    n++;
  }
  await client.query("commit");
  console.log(n ? `Database ready: ${n} change${n === 1 ? "" : "s"} applied.` : "Database already up to date.");
} catch (e) {
  await client.query("rollback").catch(() => {});
  console.error(`Database setup failed and was undone: ${e.message}`);
  process.exitCode = 1;
} finally { await client.end(); }
