import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { openPostgres } from "@/server/db/postgres";
import { openPglite } from "@/server/db/pglite";
import type { Database } from "@/server/db/types";
import { ensureProfile, type Profile } from "@/server/domain/profiles";

/**
 * PGlite by default. With TEST_DATABASE_URL (a throwaway server, superuser), each
 * suite gets its own database there and runs through the live-mode driver instead.
 */
export async function freshDb(): Promise<Database> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openPglite();
  const admin = openPostgres(url), name = `co_test_${randomUUID().replaceAll("-", "")}`;
  await admin.query(`create database ${name}`);
  const roles = (await admin.query("select 1 from pg_roles where rolname = 'service_role'")).length > 0;
  await admin.close();
  const target = new URL(url); target.pathname = `/${name}`;
  const db = openPostgres(target.toString());
  const boot = readFileSync("supabase/local/bootstrap.sql", "utf8");
  await db.query(roles ? boot.replace(/^create role.*$/gm, "") : boot);
  for (const f of readdirSync("supabase/migrations").sort()) await db.query(readFileSync(`supabase/migrations/${f}`, "utf8"));
  return db;
}
let n = 0;
export async function hire(db: Database, name = `worker_${++n}`): Promise<Profile> {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email, encrypted_password) values ($1, $2, 'x')", [id, `${id}@test.local`]);
  return ensureProfile(db, { id, email: "", requestedUsername: name });
}
export const balance = async (db: Database, id: string) =>
  (await db.query<{ b: number; l: number }>(
    "select pto_balance as b, (select coalesce(sum(amount),0) from currency_transactions where profile_id=$1) as l from profiles where id=$1", [id]))[0];
/** Pretend an attempt was issued earlier, so a legitimate log has had time to happen. */
export const backdate = (db: Database, attemptId: string, seconds: number) =>
  db.query("update game_attempts set issued_at = now() - make_interval(secs => $2) where id = $1", [attemptId, seconds]);
