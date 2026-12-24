import { z } from "zod";
import { jsonRoute } from "@/server/api";
import { getProfile, readGuestId, type Identity } from "@/server/auth";
import { db, one } from "@/server/db";
import { submitAttempt } from "@/server/domain/attempts";
import { AppError } from "@/server/errors";

const Body = z.object({ log: z.unknown() });

export const POST = jsonRoute<{ id: string }>(async (body, { id }) => {
  const attemptId = z.uuid().safeParse(id);
  const parsed = Body.safeParse(body);
  if (!attemptId.success || !parsed.success) throw new AppError("malformed", "Unreadable submission.", 422);
  const profile = await getProfile();
  const guestId = profile ? null : await readGuestId();
  if (!profile && !guestId) throw new AppError("unknown_attempt", "No such attempt on file.", 404);
  const who = (profile ? { profileId: profile.id, guestId: null } : { profileId: null, guestId }) as Identity;

  const database = await db();
  // Look the challenge up by attempt, so a game that crosses midnight still counts for its own day.
  const ch = await one<{ id: string; date: string; seed: string }>(database,
    `select c.id, c.challenge_date as date, c.seed from public.daily_challenges c
     join public.game_attempts a on a.challenge_id = c.id where a.id = $1`, [attemptId.data]);
  if (!ch) throw new AppError("unknown_attempt", "No such attempt on file.", 404);
  return submitAttempt(database, ch, attemptId.data, who, parsed.data.log);
});
