import type { Metadata } from "next";
import Link from "next/link";
import { EmployeeCard } from "@/components/card/employee-card";
import { GameCover } from "@/components/game/cover";
import { Countdown, LocalResetTime } from "@/components/ui/countdown";
import { gameById } from "@/games/registry";
import { addDays, nextResetMs, shortDate, utcDate, weekday } from "@/lib/dates";
import { levelProgress, liveStreak } from "@/lib/progression";
import { getProfile, readGuestId, type Identity } from "@/server/auth";
import { MatchCard } from "@/components/company/match-card";
import { cardFor } from "@/server/card-data";
import { db } from "@/server/db";
import { dailyStatus, type DailyStatus } from "@/server/domain/attempts";
import { companyView, myCompanies } from "@/server/domain/companies";
import { nextUnlock, recentResults, weekCard } from "@/server/domain/desk";
import { todaysChallenge } from "@/server/today";

export const metadata: Metadata = { title: "Desk" };

export default async function Desk({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const [profile, challenge, { welcome }] = [await getProfile(), await todaysChallenge(), await searchParams];
  const database = await db();
  const guestId = profile ? null : await readGuestId();
  const who = profile ? { profileId: profile.id, guestId: null } : guestId ? { profileId: null, guestId } : null;
  const status = await dailyStatus(database, challenge, who as Identity | null);
  const today = utcDate();

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 md:space-y-6 md:py-8 lg:px-6">
      {profile && welcome && (
        <div className="sheet flex flex-wrap items-center justify-between gap-3 bg-green p-4" role="status">
          <p className="text-lg font-semibold">Congratulations. You&apos;re hired, {profile.username}. You are employee number {profile.employee_number}.</p>
          <Link href="/employee" className="btn btn-paper btn-sm">View your badge</Link>
        </div>
      )}
      <h1 className="sr-only">Desk (dashboard)</h1>
      <TodayPanel gameId={challenge.game_id} date={challenge.challenge_date} status={status} />
      {profile ? <EmployeePanels profileId={profile.id} today={today} /> : <GuestPanel status={status} />}
    </div>
  );
}

function TodayPanel({ gameId, date, status }: { gameId: string; date: string; status: DailyStatus }) {
  const g = gameById(gameId)!, reset = nextResetMs();
  return (
    <section aria-label="Daily Assignment" className="grid overflow-hidden border-[3px] border-ink md:grid-cols-[16rem_1fr] lg:grid-cols-[22rem_1fr]" style={{ background: g.theme.bg, color: g.theme.ink }}>
      <GameCover art id={g.id} className="h-44 w-full border-b-[3px] border-ink md:h-full md:border-b-0 md:border-r-[3px]" />
      <div className="p-5 md:p-8">
        <p className="font-cond text-lg font-bold">Daily Assignment, {shortDate(date)}</p>
        <h2 className="mt-1 text-6xl md:text-8xl">{g.name}</h2>
        {status.state === "done" ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <p className="flex items-end gap-1"><span className="font-display text-7xl leading-none" data-testid="today-score">{status.result.normalized}</span><span className="font-display text-2xl">/100</span></p>
            <p className="font-semibold">{status.result.ranked ? "Filed and official." : "Filed as a guest. Not ranked yet."}<br />
              <Link className="underline underline-offset-4" href="/play/daily">See the review</Link> or <Link className="underline underline-offset-4" href={`/play/${g.id}`}>practice</Link></p>
          </div>
        ) : status.state === "void" ? (
          <p className="mt-4 text-lg font-semibold">Today&apos;s attempt was voided. <Link className="underline underline-offset-4" href={`/play/${g.id}`}>Practice for next time</Link></p>
        ) : (
          <>
            <p className="mt-3 max-w-prose text-lg font-medium">{g.description}</p>
            <Link href="/play/daily" className="btn btn-ink mt-5 w-full !min-h-14 !text-2xl sm:w-auto sm:px-10">{status.state === "in_progress" ? "Finish assignment" : "Start assignment"}</Link>
          </>
        )}
        <p className="mt-5 font-medium">Next assignment in <Countdown to={reset} className="font-type" />, at <LocalResetTime at={reset} /></p>
      </div>
    </section>
  );
}

function GuestPanel({ status }: { status: DailyStatus }) {
  return (
    <section className="sheet grid gap-5 p-5 md:grid-cols-[1fr_auto] md:items-center md:p-8">
      <div>
        <h2 className="text-4xl md:text-5xl">{status.state === "done" ? "Your score is not official yet" : "You don't work here. Yet."}</h2>
        <p className="mt-2 max-w-prose">{status.state === "done"
          ? "Get hired before the day resets and today's guest score goes on your record."
          : "Play as a guest as much as you like. Get hired to keep streaks, earn PTO and compete in a company."}</p>
      </div>
      <div className="flex flex-wrap gap-3"><Link href="/hired" className="btn btn-yellow">Get hired</Link><Link href="/sign-in" className="btn btn-paper">Sign in</Link></div>
    </section>
  );
}

async function EmployeePanels({ profileId, today }: { profileId: string; today: string }) {
  const database = await db();
  const profile = (await getProfile())!;
  const { card } = await cardFor(profile);
  const week = await weekCard(database, profileId, today);
  const recent = await recentResults(database, profileId);
  const unlock = await nextUnlock(database, profileId);
  const [company] = await myCompanies(database, profileId);
  const league = company ? await companyView(database, company.id, profileId, today) : null;
  const match = league?.live.find((m) => m.home.id === profileId || m.away?.id === profileId);
  const lv = levelProgress(profile.xp);
  const streak = liveStreak(profile.streak_current, profile.streak_last_date, today, addDays(today, -1));
  return (
    <div className="grid gap-5 md:grid-cols-12 md:gap-6">
      <section className="sheet p-4 md:col-span-7 md:p-6" aria-label="Time card">
        <div className="flex items-end justify-between">
          <h2 className="text-3xl">Time card</h2>
          <p><span className="font-display text-4xl" data-testid="streak">{streak}</span> <span className="font-semibold">day streak</span></p>
        </div>
        <ol className="mt-4 grid grid-cols-7 border-2 border-ink">
          {week.map((d) => (
            <li key={d.date} className={`border-r-2 border-ink pb-2 pt-1.5 text-center last:border-r-0 ${d.date === today ? "bg-yellow" : ""}`}>
              <span className="font-cond text-sm font-semibold md:text-base">{weekday(d.date)}</span>
              <span className={`block font-display text-2xl leading-tight md:text-4xl ${d.score === null ? "text-ink/30" : ""}`} aria-label={d.score === null ? "No score" : undefined}>{d.score ?? "--"}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-muted">{streak > 0 && streak % 7 === 0 ? "Seven straight. Attendance has noticed." : `${7 - (streak % 7)} more ${7 - (streak % 7) === 1 ? "day" : "days"} in a row for 150 PTO.`}</p>
      </section>

      <Link href="/employee" className="group order-last mx-auto w-full max-w-72 md:order-none md:col-span-5 md:row-span-4 md:max-w-80 md:self-start" aria-label="Open your Employee File">
        <EmployeeCard data={card} className="w-full drop-shadow-[0_6px_0_rgba(23,23,23,.25)] transition-transform group-hover:-rotate-1" />
      </Link>

      <section className="min-w-0 md:col-span-7" aria-label="Company">
        {!league ? (
          <div className="sheet p-4 md:p-6"><h2 className="text-3xl">No opponent this week</h2>
            <p className="mb-4 mt-2">You don&apos;t belong to a company. Join one and your daily scores start counting against somebody.</p>
            <div className="flex flex-wrap gap-3"><Link href="/companies" className="btn btn-yellow btn-sm">Find a company</Link></div></div>
        ) : (
          <>
            <div className="mb-2 flex items-end justify-between gap-3"><h2 className="truncate text-3xl">{league.company.name}</h2><Link href={`/companies/${league.company.id}`} className="link shrink-0">Full standings</Link></div>
            {match ? <MatchCard match={match} me={profileId} /> : <div className="sheet p-4"><p>{league.season?.status === "active" ? "You joined mid-season. You'll be scheduled in the next one." : "No season is running."}</p></div>}
            {league.table.length > 0 && (
              <ol className="sheet mt-3 px-4">{league.table.slice(0, 4).map((r, i) => (
                <li key={r.id} className="flex justify-between border-b border-ink/20 py-1.5 last:border-0"><span className={r.id === profileId ? "font-bold" : ""}>{i + 1}. {r.name}</span><span className="font-type">{r.wins}-{r.losses}-{r.ties}</span></li>))}</ol>
            )}
          </>
        )}
      </section>

      <section className="sheet p-4 md:col-span-7 md:p-6" aria-label="Level and rewards">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="font-semibold">Level</p>
            <p className="font-display text-5xl leading-none">{lv.level}</p>
            <Bar pct={lv.pct} label={`${lv.into} of ${lv.needed} XP to level ${lv.level + 1}`} />
          </div>
          <div>
            <p className="font-semibold">Paid time off</p>
            <p className="font-display text-5xl leading-none">{profile.pto_balance}</p>
            {unlock
              ? <Bar pct={Math.min(1, profile.pto_balance / unlock.price)} label={profile.pto_balance >= unlock.price ? `You can afford ${unlock.name}` : `${unlock.price - profile.pto_balance} PTO to ${unlock.name}`} />
              : <p className="mt-3 text-base">You own the entire store.</p>}
          </div>
        </div>
        <Link href="/store" className="link mt-4 inline-block">Visit the Company Store</Link>
      </section>

      <section className="sheet p-4 md:col-span-7 md:p-6" aria-label="Recent results">
        <h2 className="text-3xl">Recent results</h2>
        {recent.length ? (
          <ul className="mt-2">
            {recent.map((r) => (
              <li key={r.date} className="flex items-center justify-between border-b border-ink/20 py-2 last:border-0">
                <span><b className="font-semibold">{gameById(r.gameId)?.name ?? r.gameId}</b> <span className="text-muted">{shortDate(r.date)}</span></span>
                <span className="font-display text-2xl">{r.normalized}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2">Nothing filed yet. Finish today&apos;s assignment and it lands here.</p>}
      </section>
    </div>
  );
}

function Bar({ pct, label }: { pct: number; label: string }) {
  return (
    <div className="mt-2">
      <div className="h-3.5 border-2 border-ink bg-manila" aria-hidden="true"><div className="h-full bg-green" style={{ width: `${Math.max(2, pct * 100)}%` }} /></div>
      <p className="mt-1.5 text-base leading-snug">{label}</p>
    </div>
  );
}
