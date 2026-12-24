import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { GameShell } from "@/components/game/game-shell";
import { gameById } from "@/games/registry";
import { nextResetMs, utcDate } from "@/lib/dates";
import { getProfile, readGuestId, type Identity } from "@/server/auth";
import { db } from "@/server/db";
import { online } from "@/server/health";
import { dailyStatus } from "@/server/domain/attempts";
import { todaysChallenge, todaysGame } from "@/server/today";

type Props = { params: Promise<{ game: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { game } = await params;
  return { title: game === "daily" ? "Daily Assignment" : gameById(game)?.name ?? "Not found" };
}

export default async function PlayPage({ params }: Props) {
  const { game } = await params;
  const profile = await getProfile();
  if (game === "daily") {
    if (!(await online())) redirect(`/play/${await todaysGame()}`); // nothing can be filed, so practice it
    const challenge = await todaysChallenge();
    const guestId = profile ? null : await readGuestId();
    const who = profile ? { profileId: profile.id, guestId: null } : guestId ? { profileId: null, guestId } : null;
    const status = await dailyStatus(await db(), challenge, who as Identity | null);
    return <GameShell gameId={challenge.game_id} mode="daily" signedIn={!!profile} date={challenge.challenge_date} resetAt={nextResetMs()} initial={status} />;
  }
  const g = gameById(game);
  if (!g) notFound();
  return <GameShell gameId={g.id} mode="practice" signedIn={!!profile} date={utcDate()} resetAt={nextResetMs()} initial={{ state: "open" }} />;
}
