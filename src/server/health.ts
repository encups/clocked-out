import "server-only";
import { connection } from "next/server";
import { db } from "./db";
import { databaseUrl, isConfigured, supabaseKey, supabaseUrl } from "./env";

export type Problem = "settings" | "password" | "unreachable" | "tables" | "unknown";
const GOOD_FOR_MS = 30_000, BAD_FOR_MS = 5_000;
let last: { at: number; problem: Problem | null } | null = null;

function diagnose(e: unknown): Problem {
  const { code = "", message = "" } = e as { code?: string; message?: string };
  if (code === "42P01" || code === "3F000") return "tables";
  if (code === "28P01" || code === "28000" || /password|tenant or user/i.test(message)) return "password";
  if (/^(ENOTFOUND|ECONN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN)/.test(code) || /timeout|terminated/i.test(message)) return "unreachable";
  return "unknown";
}
/** What stands between this deployment and a working database, if anything. */
export async function problem(): Promise<Problem | null> {
  await connection(); // the answer can change, so never decide it at build time
  if (!isConfigured()) return "settings";
  if (last && Date.now() - last.at < (last.problem ? BAD_FOR_MS : GOOD_FOR_MS)) return last.problem;
  let found: Problem | null = null;
  try { await (await db()).query("select 1 from public.party_participants limit 1"); }
  catch (e) { found = diagnose(e); console.error(`Database check failed (${found})`, e); }
  last = { at: Date.now(), problem: found };
  return found;
}
export const online = async () => (await problem()) === null;
export const missing = () => ({ supabase: !supabaseUrl() || !supabaseKey(), database: !databaseUrl() });
