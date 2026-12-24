import { jsonRoute } from "@/server/api";
import { resolveIdentity } from "@/server/auth";
import { db } from "@/server/db";
import { startAttempt } from "@/server/domain/attempts";
import { AppError } from "@/server/errors";
import { todaysChallenge } from "@/server/today";

export const POST = jsonRoute(async () => {
  const who = await resolveIdentity();
  const out = await startAttempt(await db(), await todaysChallenge(), who);
  if ("expired" in out) throw new AppError("attempt_expired", "Today's official attempt was started and never finished.", 410);
  return { ...out, ranked: who.profileId !== null };
});
