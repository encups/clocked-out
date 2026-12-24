import { GAMES } from "@/games/registry";
import { addDays } from "@/lib/dates";
import { REWARDS, XP, levelForXp, nextStreak } from "@/lib/progression";
import { one, type Sql } from "../db/types";
import { sendMemo, type Profile } from "./profiles";

export interface RewardSummary {
  pto: { label: string; amount: number }[];
  xp: number; level: number; leveledUp: boolean; streak: number; certifications: string[];
}

export async function awardPto(sql: Sql, profileId: string, amount: number, reason: string, ref: string) {
  return (await one<{ ok: boolean }>(sql, "select public.award_pto($1,$2,$3,$4) as ok", [profileId, amount, reason, ref]))!.ok;
}

export async function certify(sql: Sql, profileId: string, id: string): Promise<string | null> {
  const row = await one<{ name: string }>(sql,
    `with ins as (insert into public.profile_achievements (profile_id, achievement_id) values ($1,$2)
       on conflict do nothing returning achievement_id)
     select a.name from public.achievements a join ins on ins.achievement_id = a.id`, [profileId, id]);
  if (row) await sendMemo(sql, profileId, `cert:${id}`, `Certification earned: ${row.name}`,
    "It has been added to your permanent record.", "/employee");
  return row?.name ?? null;
}

/** Adds XP and pays for any levels crossed. Call inside a transaction. */
export async function addXp(sql: Sql, profileId: string, amount: number) {
  const { xp } = (await one<{ xp: number }>(sql,
    "update public.profiles set xp = xp + $2 where id = $1 returning xp", [profileId, amount]))!;
  const before = levelForXp(xp - amount), level = levelForXp(xp);
  const paid: { label: string; amount: number }[] = [];
  for (let l = before + 1; l <= level; l++) {
    if (await awardPto(sql, profileId, REWARDS.levelUp, "level_up", `level-${l}`)) {
      paid.push({ label: `Reached level ${l}`, amount: REWARDS.levelUp });
      await sendMemo(sql, profileId, `level:${l}`, `You are now a level ${l} employee`,
        `${REWARDS.levelUp} PTO has been credited. Your responsibilities have also increased.`, "/store");
    }
  }
  if (level >= 5) await certify(sql, profileId, "level-5");
  return { level, leveledUp: level > before, paid };
}

/**
 * Pays out one ranked score. Must run in the transaction that created or claimed
 * that score: one score per player per day is what makes XP and streaks once-only,
 * and the ledger's unique key independently protects PTO.
 */
export async function settleRankedScore(
  sql: Sql, profileId: string, s: { date: string; normalized: number; durationMs: number },
): Promise<RewardSummary> {
  const p = (await one<Profile>(sql, "select * from public.profiles where id = $1 for update", [profileId]))!;
  const streak = nextStreak(p.streak_current, p.streak_last_date, s.date, addDays(s.date, -1));
  await sql.query(
    `update public.profiles set streak_current = $2, streak_best = greatest(streak_best, $2),
       streak_last_date = $3, play_ms = play_ms + $4 where id = $1`,
    [profileId, streak, s.date, Math.round(s.durationMs)]);

  const pto: RewardSummary["pto"] = [];
  if (await awardPto(sql, profileId, REWARDS.daily, "daily", s.date)) {
    pto.push({ label: "Daily Assignment", amount: REWARDS.daily });
  }
  if (streak % 7 === 0 && await awardPto(sql, profileId, REWARDS.streak7, "streak_7", s.date)) {
    pto.push({ label: "Seven-day streak", amount: REWARDS.streak7 });
  }
  const xp = XP.dailyBase + s.normalized;
  const lv = await addXp(sql, profileId, xp);
  pto.push(...lv.paid);

  const { games } = (await one<{ games: number }>(sql,
    "select count(distinct game_id) as games from public.scores where profile_id = $1", [profileId]))!;
  const earned = [
    "hired",
    streak >= 3 && "streak-3", streak >= 7 && "streak-7", streak >= 30 && "streak-30",
    s.normalized >= 90 && "score-90", s.normalized === 100 && "score-100",
    GAMES.length >= 5 && games >= GAMES.length && "all-games",
  ].filter((x): x is string => !!x);
  const certifications: string[] = [];
  for (const id of earned) { const n = await certify(sql, profileId, id); if (n) certifications.push(n); }
  return { pto, xp, level: lv.level, leveledUp: lv.leveledUp, streak, certifications };
}
