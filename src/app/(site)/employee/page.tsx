import type { Metadata } from "next";
import Link from "next/link";
import { CardStudio } from "@/components/card/card-studio";
import { EmployeeCard } from "@/components/card/employee-card";
import { gameById } from "@/games/registry";
import { DEFAULT_AVATAR } from "@/lib/avatar";
import { shortDate } from "@/lib/dates";
import { SKILLS } from "@/lib/progression";
import { signOutAction } from "@/server/actions/auth";
import { getProfile } from "@/server/auth";
import { cardFor } from "@/server/card-data";
import { db } from "@/server/db";
import { recentResults } from "@/server/domain/desk";

export const metadata: Metadata = { title: "Employee File" };

const playTime = (ms: number) => {
  const min = Math.floor(ms / 60_000);
  return min < 1 ? "Under a minute" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} hr ${min % 60} min`;
};

export default async function EmployeePage() {
  const profile = await getProfile();
  if (!profile) return <Visitor />;
  const { card, record } = await cardFor(profile);
  const database = await db();
  const recent = await recentResults(database, profile.id, 10);
  const certs = await database.query<{ id: string; name: string; description: string; earned_at: string | null }>(
    `select a.id, a.name, a.description, p.earned_at from public.achievements a
     left join public.profile_achievements p on p.achievement_id = a.id and p.profile_id = $1 order by a.sort`, [profile.id]);
  const facts: [string, string | number][] = [
    ["Record", `${record.wins}W ${record.losses}L ${record.ties}T`], ["Championships", record.championships],
    ["Current streak", `${card.streak} days`], ["Best streak", `${profile.streak_best} days`],
    ["Ranked games", record.rankedPlayed], ["Time played", playTime(profile.play_ms)],
    ["Experience", `${profile.xp} XP`], ["Hired", shortDate(profile.created_at.slice(0, 10))],
  ];
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 md:grid-cols-[22rem_1fr] md:gap-10 md:py-10 lg:px-6">
      <div>
        <h1 className="mb-5 text-4xl md:text-5xl">Employee File</h1>
        <CardStudio key={`${card.username}|${card.jobTitle}|${JSON.stringify(card.avatar)}`} card={card} />
      </div>
      <div className="space-y-6">
        <section className="sheet p-4 md:p-6">
          <h2 className="text-3xl">Skills</h2>
          <ul className="mt-3 space-y-2.5">
            {SKILLS.map((s) => {
              const r = record.ratings.skills[s];
              return (
                <li key={s} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3">
                  <span className="font-semibold capitalize">{s}</span>
                  <span className="h-4 border-2 border-ink bg-manila"><span className={`block h-full ${r.provisional ? "bg-ink/40" : "bg-ink"}`} style={{ width: `${r.value ?? 0}%` }} /></span>
                  <span className="text-right font-display text-2xl">{r.value ?? "--"}</span>
                </li>
              );
            })}
          </ul>
          {record.ratings.overall.provisional && (
            <p className="mt-4 text-base text-muted">Ratings are provisional until you have five ranked scores covering every skill. Lighter bars still need more data.</p>
          )}
        </section>
        <section className="sheet p-4 md:p-6">
          <h2 className="text-3xl">Record</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            {facts.map(([k, v]) => <div key={k}><dt className="text-base text-muted">{k}</dt><dd className="font-display text-xl">{v}</dd></div>)}
          </dl>
        </section>
        <section className="sheet p-4 md:p-6">
          <h2 className="text-3xl">Certifications</h2>
          <p className="text-base text-muted">Achievements</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {certs.map((c) => (
              <li key={c.id} className={`border-2 p-3 ${c.earned_at ? "border-ink bg-yellow" : "border-dashed border-ink/40"}`}>
                <p className="font-semibold">{c.name}</p><p className="text-base">{c.description}</p>
                <p className="mt-1 text-base text-muted">{c.earned_at ? <span className="text-ink">Earned {shortDate(c.earned_at.slice(0, 10))}</span> : "Not earned"}</p>
              </li>
            ))}
          </ul>
        </section>
        <section className="sheet p-4 md:p-6">
          <h2 className="text-3xl">Performance history</h2>
          {recent.length ? (
            <ul className="mt-2">{recent.map((r) => (
              <li key={r.date} className="flex justify-between border-b border-ink/20 py-2 last:border-0"><span><b className="font-semibold">{gameById(r.gameId)?.name}</b> <span className="text-muted">{shortDate(r.date)}</span></span><span className="font-display text-2xl">{r.normalized}</span></li>
            ))}</ul>
          ) : <p className="mt-2">No ranked scores yet. <Link className="link" href="/play/daily">Play today&apos;s assignment</Link></p>}
        </section>
        <form action={signOutAction}><button className="btn btn-paper btn-sm">Sign out</button></form>
      </div>
    </div>
  );
}

function Visitor() {
  return (
    <div className="mx-auto grid max-w-4xl items-center gap-8 px-4 py-8 md:grid-cols-2 md:py-16">
      <EmployeeCard className="mx-auto w-full max-w-72" data={{
        username: "Visitor", employeeNumber: null, jobTitle: "Must be escorted", avatar: DEFAULT_AVATAR, level: 1,
        ratings: null, wins: 0, losses: 0, championships: 0, streak: 0, equipped: { color: "color-toner" } }} />
      <div>
        <h1 className="text-5xl md:text-7xl">You have a visitor pass.</h1>
        <p className="mt-4 text-lg">Get hired for a numbered badge with your name, your ratings and a face you can design.</p>
        <div className="mt-6 flex gap-3"><Link href="/hired" className="btn btn-yellow">Get hired</Link><Link href="/sign-in" className="btn btn-paper">Sign in</Link></div>
      </div>
    </div>
  );
}
