import { createHmac } from "node:crypto";
import { GAMES } from "@/games/registry";
import type { GameId } from "@/games/sdk/types";
import { dayIndex } from "@/lib/dates";
import { one, type Sql } from "../db/types";

export interface Challenge { id: string; challenge_date: string; game_id: GameId; seed: string }

/** The rotation: one game per UTC day, in registry order. Safe to show publicly. */
export function gameForDate(date: string): GameId {
  const forced = process.env.APP_MODE === "local" ? process.env.LOCAL_FORCE_GAME : undefined;
  if (forced && GAMES.some((g) => g.id === forced)) return forced as GameId;
  return GAMES[dayIndex(date) % GAMES.length].id;
}

/** Unpredictable without the server secret, so tomorrow can't be rehearsed. */
export const seedForDate = (secret: string, date: string, game: string) =>
  createHmac("sha256", secret).update(`${date}:${game}`).digest("hex").slice(0, 32);

/** The row is written once and then fixed: a mid-day deploy can't change the game. */
export async function challengeFor(sql: Sql, date: string, secret: string): Promise<Challenge> {
  const find = () => one<Challenge>(sql, "select * from public.daily_challenges where challenge_date = $1", [date]);
  const existing = await find();
  if (existing) return existing;
  const game = gameForDate(date);
  await sql.query(
    "insert into public.daily_challenges (challenge_date, game_id, seed) values ($1,$2,$3) on conflict do nothing",
    [date, game, seedForDate(secret, date, game)]);
  return (await find())!;
}
