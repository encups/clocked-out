import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { EmployeeCard } from "@/components/card/employee-card";
import { GameCover } from "@/components/game/cover";
import { LandingClock } from "@/components/landing-clock";
import { Countdown } from "@/components/ui/countdown";
import { gameById } from "@/games/registry";
import { nextResetMs } from "@/lib/dates";
import { SAMPLE_CARDS } from "@/lib/samples";
import { todaysGame } from "@/server/today";

const WEEK = [["Mon", 84, 1], ["Tue", 61, 1], ["Wed", 0, 0], ["Thu", 92, 1], ["Fri", 77, 1], ["Sat", 48, 0], ["Sun", 88, 1]] as const;

export default async function Landing() {
  const today = gameById(await todaysGame())!;
  return (
    <>
      <section className="border-b-[3px] border-ink bg-yellow">
        <div className="mx-auto grid max-w-6xl gap-7 px-4 py-7 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-12 md:py-10 lg:px-6">
          <div>
            <h1><Wordmark stacked className="w-full max-w-[34rem] md:max-w-[clamp(17rem,50vh,34rem)]" accent="#F45050" /></h1>
            <p className="mt-5 text-xl font-semibold leading-snug md:text-2xl">Terrible for productivity.<br />Great for morale.</p>
            <Link href="/play/daily" className="btn btn-ink mt-6 w-full !min-h-16 !text-3xl md:w-auto md:px-12" style={{ "--key-side": "#8a6d0e" } as React.CSSProperties}>Play now</Link>
            <p className="mt-4 text-base font-medium">Today: {today.name}, {today.durationLabel}. No account needed.</p>
          </div>
          <LandingClock dailyName={today.name} />
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-12 md:grid-cols-[minmax(0,18rem)_1fr] md:items-center md:gap-12 md:py-20 lg:px-6">
        <GameCover id={today.id} className="mx-auto w-full max-w-64 border-2 border-ink md:max-w-none" />
        <div>
          <h2 className="text-5xl md:text-7xl">Today&apos;s assignment: {today.name}</h2>
          <p className="mt-4 max-w-prose text-lg">{today.description} Everyone gets the same one, and everyone gets one official try.</p>
          <p className="mt-3">Replaced in <Countdown to={nextResetMs()} className="font-type text-lg" /></p>
          <Link href="/play/daily" className="btn btn-yellow mt-5">Play today&apos;s game</Link>
        </div>
      </section>

      <section className="border-y-[3px] border-ink bg-manila">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-2 md:items-center md:gap-14 md:py-20 lg:px-6">
          <div>
            <h2 className="text-5xl md:text-7xl">Start a company. Ruin a friendship.</h2>
            <p className="mt-4 max-w-prose text-lg">A company is a league. Each week you&apos;re matched against one coworker, and your best five daily scores out of seven decide it. Miss a day and nobody has to know.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/companies#join" className="btn btn-yellow">Join a company</Link>
              <Link href="/companies#create" className="btn btn-paper">Start one</Link>
            </div>
          </div>
          <figure className="sheet p-4 md:rotate-1 md:p-6">
            <figcaption className="flex justify-between"><span className="form-label">Weekly time card</span><span className="form-label !text-red-deep">Example</span></figcaption>
            <ol className="mt-3">
              {WEEK.map(([d, s, counts]) => (
                <li key={d} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3 border-t border-ink/25 py-1.5">
                  <span className="font-cond text-lg font-bold">{d}</span>
                  <span className="h-4 bg-ink/10"><span className={`block h-full ${counts ? "bg-ink" : "bg-ink/30"}`} style={{ width: `${s}%` }} /></span>
                  <span className={`text-right font-display text-xl ${counts ? "" : "text-muted line-through"}`}>{s || "--"}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 flex items-baseline justify-between border-t-[3px] border-ink pt-2"><span className="font-semibold">Best five count</span><span className="font-display text-4xl">402</span></p>
          </figure>
        </div>
      </section>

      <section className="overflow-hidden bg-blue text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20 lg:px-6">
          <div className="relative mx-auto h-[17.5rem] w-full max-w-md md:h-[30rem]">
            <EmployeeCard data={SAMPLE_CARDS[2]} className="absolute left-0 top-10 w-[46%] -rotate-9 md:w-[52%]" />
            <EmployeeCard data={SAMPLE_CARDS[0]} className="absolute right-0 top-10 w-[46%] rotate-9 md:w-[52%]" />
            <EmployeeCard data={SAMPLE_CARDS[1]} className="absolute left-1/2 top-2 w-[54%] -translate-x-1/2 md:w-[60%]" />
          </div>
          <div>
            <h2 className="text-5xl md:text-7xl">You are your badge.</h2>
            <p className="mt-4 max-w-prose text-lg">Your scores build a rating in five skills. Showing up earns PTO, which buys brass nameplates and questionable carpet. It does not buy ratings.</p>
            <p className="mt-3 text-base">Badges shown are samples.</p>
            <Link href="/hired" className="btn btn-yellow mt-5">Get hired</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 md:py-20 lg:px-6">
        <div className="grid gap-8 md:grid-cols-[1fr_1.1fr] md:items-center">
          <div>
            <h2 className="text-5xl md:text-7xl">Mandatory fun.</h2>
            <p className="mt-4 max-w-prose text-lg">Water Cooler is a party game for the whole office. Everyone answers a terrible question in secret, then guesses what the majority said. One person hosts, everyone joins on their phone with a code.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/party" className="btn btn-red">Host a party</Link>
              <Link href="/party#join" className="btn btn-paper">Enter a room code</Link>
            </div>
          </div>
          <div className="grid gap-3" aria-label="Example question">
            <p className="font-display text-3xl uppercase md:text-4xl">Which is worse?</p>
            <p className="border-2 border-ink bg-red p-5 text-xl font-semibold">A meeting that could have been an email</p>
            <p className="border-2 border-ink bg-green p-5 text-xl font-semibold">An email that becomes a meeting</p>
          </div>
        </div>
      </section>

      <footer className="on-dark bg-ink px-4 py-10 text-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 lg:px-2">
          <Wordmark className="h-8" />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link className="link" href="/arcade">Arcade</Link><Link className="link" href="/performance-review">Performance Review</Link>
            <Link className="link" href="/store">Company Store</Link><Link className="link" href="/sign-in">Sign in</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
