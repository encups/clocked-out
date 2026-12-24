import type { Metadata } from "next";
import { ArcadeLibrary, type ArcadeEntry } from "@/components/game/arcade-library";
import { GAMES } from "@/games/registry";
import { getProfile } from "@/server/auth";
import { db } from "@/server/db";
import { todaysChallenge } from "@/server/today";

export const metadata: Metadata = { title: "Arcade: The Breakroom" };

export default async function Arcade() {
  const database = await db();
  const profile = await getProfile();
  const today = (await todaysChallenge()).game_id;
  const rows = await database.query<{ id: string; requires_premium: boolean; mine: number | null; top: number | null; top_name: string | null }>(
    `select g.id, g.requires_premium,
       (select max(normalized) from public.scores s where s.game_id = g.id and s.profile_id = $1) as mine, t.normalized as top, t.username as top_name
     from public.games g left join lateral (
       select s.normalized, p.username from public.scores s join public.profiles p on p.id = s.profile_id
       where s.game_id = g.id order by s.normalized desc, s.created_at limit 1) t on true
     where g.is_active`, [profile?.id ?? null]);
  const games = GAMES.flatMap((g): ArcadeEntry[] => {
    const r = rows.find((x) => x.id === g.id);
    return r ? [{ id: g.id, name: g.name, tagline: g.tagline, category: g.category, duration: g.durationLabel, premium: r.requires_premium, isToday: g.id === today, mine: r.mine, top: r.top, topName: r.top_name }] : [];
  });
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10 lg:px-6">
      <h1 className="text-5xl md:text-7xl">The Breakroom</h1>
      <p className="mt-2 max-w-prose text-lg">The arcade. Practice anything, as often as you like. Every run is different and none of it is ranked.</p>
      <ArcadeLibrary games={games} />
    </div>
  );
}
