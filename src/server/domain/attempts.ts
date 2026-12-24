import { gameById } from "@/games/registry";
import type { BreakdownLine, GameId } from "@/games/sdk/types";
import type { Identity } from "../auth";
import { one, type Database, type Sql } from "../db/types";
import { AppError } from "../errors";
import type { Challenge } from "./daily";
import { settleRankedScore, type RewardSummary } from "./rewards";

const MAX_RESUMES = 1;
/** Slack between "game finished" and "server heard about it". */
const SUBMIT_GRACE_MS = 10 * 60_000;
/** Allows for clock granularity only; the server clock starts before the client's. */
const EARLY_TOLERANCE_MS = 750;

interface AttemptRow {
  id: string; challenge_id: string; game_id: GameId; profile_id: string | null; guest_id: string | null;
  status: "issued" | "scored" | "rejected" | "expired"; resumes: number; issued_at: string; elapsed_ms: number;
}
export interface ScoreResult {
  gameId: GameId; date: string; raw: number; normalized: number; breakdown: BreakdownLine[]; ranked: boolean;
}
export type DailyStatus =
  | { state: "open" } | { state: "in_progress"; canResume: boolean }
  | { state: "done"; result: ScoreResult } | { state: "void"; reason: string };

const ATTEMPT = `select *, extract(epoch from (now() - issued_at)) * 1000 as elapsed_ms from public.game_attempts`;
const where = (who: Identity) =>
  who.profileId ? { col: "profile_id", id: who.profileId } : { col: "guest_id", id: who.guestId! };

const isStale = (a: AttemptRow) => Number(a.elapsed_ms) > gameById(a.game_id)!.maxDurationMs + SUBMIT_GRACE_MS;

async function findAttempt(sql: Sql, challengeId: string, who: Identity, lock = false) {
  const { col, id } = where(who);
  return one<AttemptRow>(sql, `${ATTEMPT} where challenge_id = $1 and ${col} = $2${lock ? " for update" : ""}`, [challengeId, id]);
}
export async function resultFor(sql: Sql, attemptId: string): Promise<ScoreResult | null> {
  return one<ScoreResult>(sql,
    `select game_id as "gameId", challenge_date as date, raw_score as raw, normalized, breakdown, ranked
     from public.scores where attempt_id = $1`, [attemptId]);
}

export async function dailyStatus(sql: Sql, challenge: Challenge, who: Identity | null): Promise<DailyStatus> {
  const a = who && (await findAttempt(sql, challenge.id, who));
  if (!a) return { state: "open" };
  if (a.status === "scored") return { state: "done", result: (await resultFor(sql, a.id))! };
  if (a.status === "issued" && !isStale(a)) return { state: "in_progress", canResume: a.resumes < MAX_RESUMES };
  return { state: "void", reason: a.status === "rejected" ? "rejected" : "expired" };
}

/** Issues the one official attempt, or re-issues it once after a dropped connection. */
export async function startAttempt(database: Database, challenge: Challenge, who: Identity) {
  return database.transaction(async (tx) => {
    const inserted = await one<{ id: string }>(tx,
      `insert into public.game_attempts (challenge_id, game_id, profile_id, guest_id) values ($1,$2,$3,$4)
       on conflict do nothing returning id`, [challenge.id, challenge.game_id, who.profileId, who.guestId]);
    if (inserted) return { attemptId: inserted.id, gameId: challenge.game_id, seed: challenge.seed };

    const a = (await findAttempt(tx, challenge.id, who, true))!;
    if (a.status !== "issued") {
      throw new AppError("already_played", "You have already clocked today's assignment.", 409);
    }
    if (a.resumes >= MAX_RESUMES || isStale(a)) {
      await tx.query("update public.game_attempts set status = 'expired' where id = $1", [a.id]);
      return { expired: true as const };
    }
    await tx.query("update public.game_attempts set resumes = resumes + 1, issued_at = now() where id = $1", [a.id]);
    return { attemptId: a.id, gameId: challenge.game_id, seed: challenge.seed };
  });
}

export type SubmitOutcome =
  | { status: "scored" | "duplicate"; result: ScoreResult; rewards: RewardSummary | null }
  | { status: "rejected"; reason: string };

/** The client sends what the player did, never a score. The server replays it. */
export async function submitAttempt(
  database: Database, challenge: { id: string; date: string; seed: string }, attemptId: string, who: Identity, rawLog: unknown,
): Promise<SubmitOutcome> {
  return database.transaction(async (tx) => {
    const { col, id } = where(who);
    const a = await one<AttemptRow>(tx, `${ATTEMPT} where id = $1 and ${col} = $2 for update`, [attemptId, id]);
    if (!a || a.challenge_id !== challenge.id) throw new AppError("unknown_attempt", "No such attempt on file.", 404);
    if (a.status === "scored") return { status: "duplicate", result: (await resultFor(tx, a.id))!, rewards: null };
    if (a.status !== "issued") return { status: "rejected", reason: a.status };

    const game = gameById(a.game_id)!;
    const parsed = game.logSchema.safeParse(rawLog);
    if (!parsed.success) throw new AppError("malformed_log", "That submission was not filled out correctly.", 422);
    const log = parsed.data;
    const config = game.createConfig(challenge.seed);

    const close = async (status: "rejected" | "expired", reason: string): Promise<SubmitOutcome> => {
      await tx.query("update public.game_attempts set status=$2, reject_reason=$3, input_log=$4::jsonb, submitted_at=now() where id=$1",
        [a.id, status, reason, JSON.stringify(log)]);
      return { status: "rejected", reason };
    };
    if (isStale(a)) return close("expired", "expired");
    const verdict = game.evaluate(config, log);
    if (!verdict.ok) return close("rejected", verdict.reason);
    const needed = game.minElapsedMs(config, log);
    if (Number(a.elapsed_ms) + EARLY_TOLERANCE_MS < needed) return close("rejected", "faster_than_possible");

    await tx.query(
      "update public.game_attempts set status='scored', input_log=$2::jsonb, submitted_at=now(), flags=$3 where id=$1",
      [a.id, JSON.stringify(log), verdict.flags]);
    const durationMs = Math.min(Number(a.elapsed_ms), game.maxDurationMs);
    await tx.query(
      `insert into public.scores (attempt_id, game_id, challenge_date, profile_id, guest_id, raw_score, normalized, breakdown, duration_ms)
       values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
      [a.id, a.game_id, challenge.date, a.profile_id, a.guest_id, verdict.raw, verdict.normalized,
        JSON.stringify(verdict.breakdown), Math.round(durationMs)]);
    const rewards = a.profile_id
      ? await settleRankedScore(tx, a.profile_id, { date: challenge.date, normalized: verdict.normalized, durationMs })
      : null;
    return { status: "scored", result: (await resultFor(tx, a.id))!, rewards };
  });
}

/**
 * Makes today's guest score official for a player with no attempt of their own.
 * Returns null when there is nothing eligible to claim.
 */
export async function claimGuestScore(database: Database, challenge: Challenge, profileId: string, guestId: string) {
  return database.transaction(async (tx) => {
    await tx.query("select 1 from public.profiles where id = $1 for update", [profileId]);
    if (await one(tx, "select 1 from public.game_attempts where challenge_id = $1 and profile_id = $2", [challenge.id, profileId])) return null;
    const a = await one<{ id: string }>(tx,
      `update public.game_attempts set profile_id = $3
       where challenge_id = $1 and guest_id = $2 and profile_id is null and status = 'scored' returning id`,
      [challenge.id, guestId, profileId]);
    if (!a) return null;
    const s = (await one<{ normalized: number; duration_ms: number }>(tx,
      "update public.scores set profile_id = $2 where attempt_id = $1 returning normalized, duration_ms", [a.id, profileId]))!;
    return settleRankedScore(tx, profileId, { date: challenge.challenge_date, normalized: s.normalized, durationMs: s.duration_ms });
  });
}
