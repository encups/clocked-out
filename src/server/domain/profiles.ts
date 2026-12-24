import { computeRatings, type Ratings } from "@/lib/progression";
import type { GameId } from "@/games/sdk/types";
import { gameById } from "@/games/registry";
import { randomAvatar, type AvatarConfig } from "@/lib/avatar";
import type { AuthUser } from "../auth/types";
import { one, type Sql } from "../db/types";
import { AppError } from "../errors";

export interface Profile {
  id: string; username: string; employee_number: number; job_title: string; avatar: AvatarConfig;
  xp: number; pto_balance: number; streak_current: number; streak_best: number;
  streak_last_date: string | null; play_ms: number; created_at: string;
}
export const USERNAME = /^[A-Za-z0-9_]{3,18}$/;

/** Creates the profile on first sight of an auth user; safe to race. */
export async function ensureProfile(sql: Sql, user: AuthUser): Promise<Profile> {
  const find = () => one<Profile>(sql, "select * from public.profiles where id = $1", [user.id]);
  const existing = await find();
  if (existing) return existing;
  const wanted = user.requestedUsername && USERNAME.test(user.requestedUsername) ? user.requestedUsername : null;
  const fallback = `temp_${user.id.replace(/-/g, "").slice(0, 10)}`;
  for (const name of [wanted, fallback]) {
    if (!name) continue;
    await sql.query(
      "insert into public.profiles (id, username, avatar) values ($1, $2, $3::jsonb) on conflict do nothing",
      [user.id, name, JSON.stringify(randomAvatar())]);
    const made = await find();
    if (made) return made;
  }
  throw new AppError("profile_failed", "HR could not open your file. Try again.", 500);
}

export async function usernameTaken(sql: Sql, name: string, exceptId?: string) {
  return !!(await one(sql, "select 1 from public.profiles where lower(username) = lower($1) and id is distinct from $2",
    [name, exceptId ?? null]));
}

export async function updateProfile(sql: Sql, id: string, input: { username: string; jobTitle: string; avatar: AvatarConfig }) {
  if (await usernameTaken(sql, input.username, id)) {
    throw new AppError("username_taken", "Someone already answers to that name.", 409);
  }
  await sql.query("update public.profiles set username = $2, job_title = $3, avatar = $4::jsonb where id = $1",
    [id, input.username, input.jobTitle, JSON.stringify(input.avatar)]);
}

export interface EmployeeRecord {
  ratings: Ratings; wins: number; losses: number; ties: number; championships: number; rankedPlayed: number;
}
export async function employeeRecord(sql: Sql, id: string): Promise<EmployeeRecord> {
  const scores = await sql.query<{ gameId: GameId; normalized: number }>(
    `select game_id as "gameId", normalized from public.scores where profile_id = $1 order by challenge_date desc limit 60`, [id]);
  const rec = (await one<{ wins: number; losses: number; ties: number; championships: number; played: number }>(sql,
    `select
      count(*) filter (where (home_id = $1 and result = 'home') or (away_id = $1 and result = 'away')) as wins,
      count(*) filter (where (home_id = $1 and result = 'away') or (away_id = $1 and result = 'home')) as losses,
      count(*) filter (where result = 'tie') as ties,
      (select count(*) from public.seasons where champion_id = $1) as championships,
      (select count(*) from public.scores where profile_id = $1) as played
     from public.matchups where home_id = $1 or away_id = $1`, [id]))!;
  return {
    ratings: computeRatings(scores, (g) => gameById(g)?.skills ?? {}),
    wins: rec.wins, losses: rec.losses, ties: rec.ties, championships: rec.championships, rankedPlayed: rec.played,
  };
}

export async function equippedFor(sql: Sql, id: string): Promise<Partial<Record<string, string>>> {
  const rows = await sql.query<{ slot: string; item_id: string }>(
    "select slot, item_id from public.equipped_cosmetics where profile_id = $1", [id]);
  return Object.fromEntries(rows.map((r) => [r.slot, r.item_id]));
}

export async function sendMemo(sql: Sql, profileId: string, key: string, subject: string, body: string, href?: string) {
  await sql.query(
    `insert into public.memos (profile_id, dedupe_key, subject, body, href) values ($1,$2,$3,$4,$5)
     on conflict (profile_id, dedupe_key) do nothing`, [profileId, key, subject, body, href ?? null]);
}
