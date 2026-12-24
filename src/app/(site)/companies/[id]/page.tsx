import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/card/avatar";
import { Command, CompanySettings, InvitePanel, SeasonStart } from "@/components/company/forms";
import { CompanyLogo } from "@/components/company/logo";
import { MatchCard } from "@/components/company/match-card";
import { readAvatar } from "@/lib/avatar";
import { addDays, shortDate, utcDate } from "@/lib/dates";
import { TIE_RULES } from "@/lib/schedule";
import { getProfile } from "@/server/auth";
import { db } from "@/server/db";
import { companyView, weekStart } from "@/server/domain/companies";

export const metadata: Metadata = { title: "Company" };
const UUID = /^[0-9a-f-]{36}$/;

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, me = await getProfile();
  if (!UUID.test(id)) notFound();
  if (!me) redirect(`/sign-in?next=/companies/${id}`);
  const v = await companyView(await db(), id, me.id, utcDate());
  if (!v) notFound();
  const { company: c, season } = v, boss = v.me.role === "commissioner", running = season?.status === "active";
  const live = [...v.live].sort((a, b) => Number(b.home.id === me.id || b.away?.id === me.id) - Number(a.home.id === me.id || a.away?.id === me.id));
  const weeks = [...new Set(v.schedule.map((m) => m.week))];
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10 lg:px-6">
      <header className="flex items-center gap-4 md:gap-6">
        <CompanyLogo logo={c.logo} className="size-16 md:size-24" />
        <div className="min-w-0"><h1 className="break-words text-4xl md:text-7xl">{c.name}</h1>
          <p className="mt-1">{season ? running ? `Season ${season.number}, week ${v.week} of ${season.weeks}` : `Season ${season.number} is over` : "No season yet"}</p></div>
      </header>
      <div className="mt-6 grid items-start gap-6 md:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          {!running && (
            <section className="sheet bg-yellow p-5"><h2 className="text-3xl">{v.members.length < 2 ? "You're the only one here" : "Ready when you are"}</h2>
              <p className="my-3">{v.members.length < 2 ? "Send the invite link to at least one person, then start a season."
                : boss ? `${v.members.length} people are on the roster. The season starts today and anyone who joins later waits for the next one.` : "Waiting for the commissioner to start a season."}</p>
              {boss && v.members.length > 1 && <SeasonStart company={c.id} members={v.members.length} />}</section>
          )}
          {running && <section><h2 className="mb-3 text-3xl">This week</h2><div className="grid gap-4">{live.map((m) => <MatchCard key={m.home.id} match={m} me={me.id} />)}</div></section>}
          {season && (
            <section><h2 className="mb-3 text-3xl">Standings</h2>
              <div className="sheet"><table className="w-full"><thead><tr className="border-b-2 border-ink text-left font-cond text-base font-bold"><th className="w-10 px-3 py-2">#</th><th>Employee</th><th className="px-2 text-right">W-L-T</th><th className="px-3 text-right">Avg</th></tr></thead>
                <tbody data-testid="standings">{v.table.map((r, i) => <tr key={r.id} className={`border-b border-ink/20 last:border-0 ${r.id === me.id ? "bg-yellow" : ""}`}><td className="px-3 py-2.5 font-display text-xl">{i + 1}</td><td className="w-full max-w-0 truncate font-semibold">{r.name}{!r.active && <span className="font-normal text-muted"> (left)</span>}</td><td className="whitespace-nowrap px-2 text-right font-type">{r.wins}-{r.losses}-{r.ties}</td><td className="px-3 text-right font-display text-xl">{r.played ? Math.round(r.avg) : "--"}</td></tr>)}</tbody></table></div>
              <p className="mt-2 text-base text-muted">Ranked by win percentage, then average weekly points. Byes don&apos;t count. Level weeks: {TIE_RULES[c.tie_rule].toLowerCase()}.</p></section>
          )}
          {season && (
            <section><h2 className="mb-3 text-3xl">Schedule</h2><div className="space-y-2">{weeks.map((w) => (
              <details key={w} className="sheet" open={running && w === v.week}><summary className="min-h-11 cursor-pointer px-4 py-2.5 font-semibold">Week {w}, {shortDate(weekStart(season, w))} to {shortDate(addDays(weekStart(season, w), 6))}</summary>
                <ul className="border-t border-ink/25 px-4 py-2">{v.schedule.filter((m) => m.week === w).map((m) => <li key={m.id} className="flex justify-between gap-3 py-1"><span className="min-w-0 truncate">{m.away_id ? <><b className={m.result === "home" ? "font-bold" : "font-normal"}>{v.names[m.home_id]}</b> vs <b className={m.result === "away" ? "font-bold" : "font-normal"}>{v.names[m.away_id]}</b></> : <>{v.names[m.home_id]} has a bye</>}</span><span className="shrink-0 font-type">{m.result === "no_contest" ? "No contest" : m.home_score !== null ? `${m.home_score}-${m.away_score}` : ""}</span></li>)}</ul></details>
            ))}</div></section>
          )}
          {v.history.length > 0 && <section><h2 className="mb-3 text-3xl">Past seasons</h2><ul className="sheet px-4">{v.history.map((s) => <li key={s.id} className="flex justify-between border-b border-ink/20 py-2.5 last:border-0"><span>Season {s.number}, {shortDate(s.starts_on)}</span><b className="font-semibold">{s.champion ? `${s.champion} won` : "No champion"}</b></li>)}</ul></section>}
        </div>
        <aside className="space-y-6">
          <section className="sheet p-5"><InvitePanel code={c.invite_code} name={c.name} /></section>
          <section className="sheet p-5"><h2 className="text-2xl">Employees ({v.members.length}/{c.max_members})</h2>
            <ul className="mt-3 space-y-3">{v.members.map((m) => (
              <li key={m.id}><div className="flex items-center gap-3"><Avatar a={readAvatar(m.avatar)} className="size-11 border-2 border-ink" /><span className="min-w-0"><span className="block truncate font-semibold">{m.username}</span><span className="block truncate text-base text-muted">{m.role === "commissioner" ? "Commissioner" : m.job_title}</span></span></div>
                {boss && m.id !== me.id && <details className="mt-1"><summary className="inline-block min-h-11 cursor-pointer py-2 font-semibold underline underline-offset-4">Manage {m.username}</summary><div className="flex flex-wrap gap-3 pb-2"><Command company={c.id} command="transfer" target={m.id} label="Make commissioner" confirm={`Hand ${c.name} to ${m.username}?`} /><Command company={c.id} command="remove" target={m.id} label="Remove" confirm={`Remove ${m.username}? Matches already scheduled still count.`} /></div></details>}</li>
            ))}</ul></section>
          {boss && <details className="sheet p-5"><summary className="cursor-pointer font-display text-2xl uppercase">Company settings</summary><div className="mt-4 space-y-6"><CompanySettings id={c.id} name={c.name} logo={c.logo} tieRule={c.tie_rule} /><Command company={c.id} command="reset-code" label="Reset invite code" confirm="Old invite links will stop working." /></div></details>}
          {(!boss || v.members.length === 1) && <Command company={c.id} command="leave" label={v.members.length === 1 ? "Close company" : "Leave company"} confirm={v.members.length === 1 ? "This permanently deletes the company and its history." : "Your remaining matches will go to your opponents."} />}
        </aside>
      </div>
    </div>
  );
}
