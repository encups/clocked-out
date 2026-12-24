import type { Metadata } from "next";
import Link from "next/link";
import { gameById } from "@/games/registry";
import { shortDate, utcDate } from "@/lib/dates";
import { getProfile } from "@/server/auth";
import { db } from "@/server/db";
import { todaysChallenge } from "@/server/today";

export const metadata: Metadata = { title: "Performance Review (leaderboard)" };
interface Row { id: string; username: string; job_title: string; score: number; rank: number; days?: number }

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const week = (await searchParams).range === "week";
  const [database, me, today] = [await db(), await getProfile(), utcDate()];
  const game = gameById((await todaysChallenge()).game_id)!;
  const rows = await database.query<Row>(week
    ? `with ranked as (select profile_id, normalized, row_number() over (partition by profile_id order by normalized desc) as n
         from public.scores where profile_id is not null and challenge_date > $1::date - 7 and challenge_date <= $1::date),
       totals as (select profile_id, sum(normalized) as score, count(*) as days from ranked where n <= 5 group by profile_id)
       select p.id, p.username, p.job_title, t.score, t.days, rank() over (order by t.score desc) as rank
       from totals t join public.profiles p on p.id = t.profile_id order by rank, p.username limit 50`
    : `select p.id, p.username, p.job_title, s.normalized as score, rank() over (order by s.normalized desc) as rank
       from public.scores s join public.profiles p on p.id = s.profile_id
       where s.challenge_date = $1::date order by rank, s.created_at limit 50`, [today]);
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} aria-current={on ? "page" : undefined} className={`grid min-h-11 place-items-center rounded-[3px] border-2 border-ink px-4 font-cond text-lg font-bold ${on ? "bg-ink text-paper" : "bg-sheet"}`}>{label}</Link>
  );
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <h1 className="text-5xl md:text-7xl">Performance Review</h1>
      <p className="mt-2 text-lg">{week ? "Leaderboard for the last seven days. Best five scores count." : `Leaderboard for ${game.name}, ${shortDate(today)}. Ranked attempts only.`}</p>
      <nav aria-label="Leaderboard range" className="mt-5 flex gap-2">{tab("/performance-review", "Today", !week)}{tab("/performance-review?range=week", "Last 7 days", week)}</nav>
      {rows.length ? (
        <ol className="sheet mt-5">
          {rows.map((r) => (
            <li key={r.id} className={`grid grid-cols-[3rem_1fr_auto] items-center gap-3 border-b border-ink/20 px-4 py-2.5 last:border-0 ${r.id === me?.id ? "bg-yellow" : ""}`}>
              <span className="font-display text-2xl">{r.rank}</span>
              <span className="min-w-0"><b className="block truncate font-semibold">{r.username}{r.id === me?.id && " (you)"}</b><span className="block truncate text-base text-muted">{r.job_title}</span></span>
              <span className="font-display text-3xl">{r.score}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div className="sheet mt-5 p-6"><p className="text-lg">Nobody has filed a ranked score yet. The top spot is unattended.</p><Link href="/play/daily" className="btn btn-yellow mt-4">Play today&apos;s assignment</Link></div>
      )}
    </div>
  );
}
