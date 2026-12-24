import { randomInt } from "node:crypto";
import { addDays, daysBetween } from "@/lib/dates";
import { REWARDS, XP } from "@/lib/progression";
import { decide, roundRobin, standings, weekTotal, weeksInCycle, type Standing, type TieRule } from "@/lib/schedule";
import type { AvatarConfig } from "@/lib/avatar";
import { one, type Database, type Sql } from "../db/types";
import { AppError } from "../errors";
import { sendMemo } from "./profiles";
import { addXp, awardPto, certify } from "./rewards";

export interface Company {
  id: string; name: string; logo: { mark: number; color: number }; invite_code: string;
  commissioner_id: string; tie_rule: TieRule; max_members: number;
}
export interface Member { id: string; username: string; job_title: string; avatar: AvatarConfig; role: "commissioner" | "member" }
export interface Season { id: string; number: number; starts_on: string; weeks: number; status: "active" | "complete"; champion_id: string | null; champion?: string | null }
export interface Matchup {
  id: string; week: number; home_id: string; away_id: string | null; home_score: number | null; away_score: number | null;
  result: "home" | "away" | "tie" | "bye" | "no_contest" | null;
}
const MAX_COMPANIES = 10;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/0/1
export const makeCode = (n = 6, chars = CODE_CHARS) => Array.from({ length: n }, () => chars[randomInt(chars.length)]).join("");

const isUnique = (e: unknown) => (e as { code?: string }).code === "23505";

export async function createCompany(db: Database, owner: string, input: { name: string; logo: Company["logo"] }): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        await assertRoom(tx, owner);
        const c = (await one<{ id: string }>(tx,
          "insert into public.companies (name, logo, invite_code, commissioner_id) values ($1,$2::jsonb,$3,$4) returning id",
          [input.name, JSON.stringify(input.logo), makeCode(), owner]))!;
        await tx.query("insert into public.company_memberships (company_id, profile_id, role) values ($1,$2,'commissioner')", [c.id, owner]);
        return c.id;
      });
    } catch (e) { if (!isUnique(e) || attempt > 4) throw e; }
  }
}
async function assertRoom(tx: Sql, profileId: string) {
  await tx.query("select 1 from public.profiles where id = $1 for update", [profileId]);
  const { n } = (await one<{ n: number }>(tx, "select count(*) as n from public.company_memberships where profile_id = $1", [profileId]))!;
  if (n >= MAX_COMPANIES) throw new AppError("too_many", `You can belong to ${MAX_COMPANIES} companies at once. That is already a lot of jobs.`);
}

export const companyByCode = (sql: Sql, code: string) =>
  one<Company & { members: number }>(sql,
    `select c.*, (select count(*) from public.company_memberships m where m.company_id = c.id) as members
     from public.companies c where invite_code = $1`, [code.trim().toUpperCase()]);

export async function joinCompany(db: Database, profileId: string, code: string): Promise<string> {
  return db.transaction(async (tx) => {
    const c = await one<Company>(tx, "select * from public.companies where invite_code = $1 for update", [code.trim().toUpperCase()]);
    if (!c) throw new AppError("bad_code", "No company uses that code. Check it with whoever sent it.", 404);
    if (await role(tx, c.id, profileId)) return c.id;
    await assertRoom(tx, profileId);
    const { n } = (await one<{ n: number }>(tx, "select count(*) as n from public.company_memberships where company_id = $1", [c.id]))!;
    if (n >= c.max_members) throw new AppError("full", "That company is fully staffed.", 409);
    await tx.query("insert into public.company_memberships (company_id, profile_id) values ($1,$2)", [c.id, profileId]);
    const { username } = (await one<{ username: string }>(tx, "select username from public.profiles where id = $1", [profileId]))!;
    await sendMemo(tx, c.commissioner_id, `join:${c.id}:${profileId}:${Date.now()}`, `${username} joined ${c.name}`, "They seem nice. They will be scheduled from the next season.", `/companies/${c.id}`);
    return c.id;
  });
}
const role = async (sql: Sql, companyId: string, profileId: string) =>
  (await one<{ role: Member["role"] }>(sql, "select role from public.company_memberships where company_id = $1 and profile_id = $2", [companyId, profileId]))?.role ?? null;

async function asCommissioner(tx: Sql, companyId: string, actor: string): Promise<Company> {
  const c = await one<Company>(tx, "select * from public.companies where id = $1 for update", [companyId]);
  if (!c || !(await role(tx, companyId, actor))) throw new AppError("not_found", "No such company.", 404);
  if (c.commissioner_id !== actor) throw new AppError("forbidden", "Only the commissioner can do that.", 403);
  return c;
}

export const updateCompany = (db: Database, actor: string, id: string, input: { name: string; logo: Company["logo"]; tieRule: TieRule }) =>
  db.transaction(async (tx) => {
    await asCommissioner(tx, id, actor);
    await tx.query("update public.companies set name=$2, logo=$3::jsonb, tie_rule=$4 where id=$1", [id, input.name, JSON.stringify(input.logo), input.tieRule]);
  });
export const resetInvite = (db: Database, actor: string, id: string) => db.transaction(async (tx) => {
  await asCommissioner(tx, id, actor);
  await tx.query("update public.companies set invite_code = $2 where id = $1", [id, makeCode()]);
});
export const removeMember = (db: Database, actor: string, id: string, target: string) => db.transaction(async (tx) => {
  const c = await asCommissioner(tx, id, actor);
  if (target === actor) throw new AppError("self", "Transfer the company before leaving it.");
  const gone = await tx.query("delete from public.company_memberships where company_id=$1 and profile_id=$2 returning 1", [id, target]);
  if (gone.length) await sendMemo(tx, target, `removed:${id}:${Date.now()}`, `You have been let go from ${c.name}`, "It's not personal. It's a restructuring.", "/companies");
});
export const transferCompany = (db: Database, actor: string, id: string, target: string) => db.transaction(async (tx) => {
  const c = await asCommissioner(tx, id, actor);
  if (target === actor || !(await role(tx, id, target))) throw new AppError("not_member", "They don't work here.");
  await tx.query("update public.company_memberships set role = case when profile_id = $2 then 'commissioner' else 'member' end where company_id = $1 and profile_id in ($2,$3)", [id, target, actor]);
  await tx.query("update public.companies set commissioner_id = $2 where id = $1", [id, target]);
  await sendMemo(tx, target, `promoted:${id}:${Date.now()}`, `You now run ${c.name}`, "More responsibility. Same pay.", `/companies/${id}`);
});
/** The last person out closes the company. */
export const leaveCompany = (db: Database, actor: string, id: string) => db.transaction(async (tx) => {
  const c = await one<Company>(tx, "select * from public.companies where id = $1 for update", [id]);
  if (!c || !(await role(tx, id, actor))) throw new AppError("not_found", "No such company.", 404);
  const { n } = (await one<{ n: number }>(tx, "select count(*) as n from public.company_memberships where company_id = $1", [id]))!;
  if (n === 1) { await tx.query("delete from public.companies where id = $1", [id]); return; }
  if (c.commissioner_id === actor) throw new AppError("commissioner", "Hand the company to someone else before you leave.");
  await tx.query("delete from public.company_memberships where company_id=$1 and profile_id=$2", [id, actor]);
});

/** Starts today, for whoever is on the roster now. Later joiners wait for the next season. */
export const startSeason = (db: Database, actor: string, id: string, cycles: number, today: string) => db.transaction(async (tx) => {
  await asCommissioner(tx, id, actor);
  if (await one(tx, "select 1 from public.seasons where company_id = $1 and status = 'active'", [id])) {
    throw new AppError("active", "A season is already running.", 409);
  }
  const members = (await tx.query<{ profile_id: string }>("select profile_id from public.company_memberships where company_id = $1", [id])).map((m) => m.profile_id);
  if (members.length < 2) throw new AppError("too_few", "A season needs at least two people.");
  for (let i = members.length - 1; i > 0; i--) { const j = randomInt(i + 1); [members[i], members[j]] = [members[j], members[i]]; }
  const pairs = roundRobin(members, cycles), weeks = weeksInCycle(members.length) * cycles;
  const season = (await one<Season>(tx,
    `insert into public.seasons (company_id, number, starts_on, weeks)
     values ($1, (select coalesce(max(number),0)+1 from public.seasons where company_id = $1), $2, $3) returning *`, [id, today, weeks]))!;
  for (const p of pairs) {
    await tx.query("insert into public.matchups (season_id, week, home_id, away_id, result) values ($1,$2,$3,$4,$5)",
      [season.id, p.week, p.home, p.away, p.away ? null : "bye"]);
  }
  for (const m of members) await sendMemo(tx, m, `season:${season.id}`, `Season ${season.number} has started`, `${weeks} ${weeks === 1 ? "week" : "weeks"}. Best five daily scores count each week.`, `/companies/${id}`);
});

export const weekStart = (s: Pick<Season, "starts_on">, week: number) => addDays(s.starts_on, (week - 1) * 7);
export const currentWeek = (s: Pick<Season, "starts_on" | "weeks">, today: string) =>
  Math.max(1, Math.min(s.weeks, Math.floor(daysBetween(s.starts_on, today) / 7) + 1));

type DayScores = Map<string, { date: string; score: number }[]>;
async function scoresBetween(sql: Sql, ids: string[], from: string, to: string): Promise<DayScores> {
  const rows = ids.length ? await sql.query<{ profile_id: string; date: string; score: number }>(
    `select profile_id, challenge_date as date, normalized as score from public.scores
     where profile_id = any($1::uuid[]) and challenge_date between $2::date and $3::date order by challenge_date`, [ids, from, to]) : [];
  const out: DayScores = new Map(ids.map((i) => [i, []]));
  for (const r of rows) out.get(r.profile_id)!.push({ date: r.date, score: r.score });
  return out;
}
const values = (m: DayScores, id: string) => (m.get(id) ?? []).map((d) => d.score);

/**
 * Closes any week that has fully ended. Runs lazily when a company is viewed and
 * from the nightly job; the row lock and `result is null` make it safe to repeat.
 */
export async function finalizeCompany(db: Database, companyId: string, today: string) {
  const due = await one(db, `select 1 from public.seasons where company_id = $1 and status = 'active'
    and (starts_on + 7 <= $2::date)`, [companyId, today]);
  if (!due) return;
  await db.transaction(async (tx) => {
    const s = await one<Season>(tx, "select * from public.seasons where company_id = $1 and status = 'active' for update", [companyId]);
    if (!s) return;
    const c = (await one<Company>(tx, "select * from public.companies where id = $1", [companyId]))!;
    const open = await tx.query<Matchup>("select * from public.matchups where season_id = $1 and result is null order by week", [s.id]);
    for (const m of open) {
      const from = weekStart(s, m.week), to = addDays(from, 6);
      if (to >= today) break;
      const days = await scoresBetween(tx, [m.home_id, m.away_id!], from, to);
      const [h, a] = [values(days, m.home_id), values(days, m.away_id!)];
      const result = decide(h, a, c.tie_rule);
      await tx.query("update public.matchups set home_score=$2, away_score=$3, result=$4, finalized_at=now() where id=$1", [m.id, weekTotal(h), weekTotal(a), result]);
      const winner = result === "home" ? m.home_id : result === "away" ? m.away_id! : null;
      if (winner) {
        if (await awardPto(tx, winner, REWARDS.matchupWin, "matchup_win", m.id)) await addXp(tx, winner, XP.matchupWin);
        await certify(tx, winner, "first-win");
      }
      for (const [id, mine, theirs] of [[m.home_id, weekTotal(h), weekTotal(a)], [m.away_id!, weekTotal(a), weekTotal(h)]] as const) {
        const line = result === "no_contest" ? "Nobody showed up. No result recorded."
          : result === "tie" ? "A tie. Nobody is satisfied." : id === winner ? `A win. ${REWARDS.matchupWin} PTO credited.` : "A loss. It has been noted.";
        await sendMemo(tx, id, `week:${m.id}`, `${c.name}, week ${m.week}: ${mine} to ${theirs}`, line, `/companies/${companyId}`);
      }
    }
    if (addDays(s.starts_on, s.weeks * 7) > today) return;
    const all = await tx.query<Matchup>("select * from public.matchups where season_id = $1", [s.id]);
    const roster = [...new Set(all.flatMap((m) => [m.home_id, m.away_id]).filter((x): x is string => !!x))];
    const top = standings(roster, all)[0];
    const champion = top && top.played > 0 ? top.id : null;
    await tx.query("update public.seasons set status = 'complete', champion_id = $2 where id = $1", [s.id, champion]);
    if (champion) {
      await certify(tx, champion, "champion");
      await sendMemo(tx, champion, `champion:${s.id}`, `You won season ${s.number} of ${c.name}`, "Employee of the Season. There is no parking space.", `/companies/${companyId}`);
    }
  });
}
export async function finalizeAll(db: Database, today: string) {
  const ids = await db.query<{ company_id: string }>("select company_id from public.seasons where status = 'active' and starts_on + 7 <= $1::date", [today]);
  for (const { company_id } of ids) await finalizeCompany(db, company_id, today);
  return ids.length;
}

export interface LiveSide { id: string; name: string; total: number; days: { date: string; score: number | null; counts: boolean }[] }
export interface LiveMatch { home: LiveSide; away: LiveSide | null; week: number; endsOn: string }
export interface CompanyView {
  company: Company; members: Member[]; me: Member; season: Season | null; week: number;
  table: (Standing & { name: string; active: boolean })[]; live: LiveMatch[]; schedule: Matchup[]; names: Record<string, string>; history: Season[];
}

export async function companyView(db: Database, companyId: string, viewer: string, today: string): Promise<CompanyView | null> {
  if (!(await role(db, companyId, viewer))) return null;
  await finalizeCompany(db, companyId, today);
  const company = (await one<Company>(db, "select * from public.companies where id = $1", [companyId]))!;
  const members = await db.query<Member>(`select p.id, p.username, p.job_title, p.avatar, m.role from public.company_memberships m
    join public.profiles p on p.id = m.profile_id where m.company_id = $1 order by m.joined_at`, [companyId]);
  const seasons = await db.query<Season>(`select s.*, p.username as champion from public.seasons s left join public.profiles p on p.id = s.champion_id
    where company_id = $1 order by number desc`, [companyId]);
  const season = seasons.find((s) => s.status === "active") ?? seasons[0] ?? null;
  const schedule = season ? await db.query<Matchup>("select * from public.matchups where season_id = $1 order by week, id", [season.id]) : [];
  const roster = [...new Set(schedule.flatMap((m) => [m.home_id, m.away_id]).filter((x): x is string => !!x))];
  const names: Record<string, string> = Object.fromEntries((await db.query<{ id: string; username: string }>(
    "select id, username from public.profiles where id = any($1::uuid[])", [[...roster, ...members.map((m) => m.id)]])).map((r) => [r.id, r.username]));
  const week = season ? currentWeek(season, today) : 1;
  const active = new Set(members.map((m) => m.id));
  return {
    company, members, me: members.find((m) => m.id === viewer)!, season, week, schedule, names,
    table: standings(roster, schedule).map((s) => ({ ...s, name: names[s.id], active: active.has(s.id) })),
    live: season?.status === "active" ? await liveWeek(db, season, week, schedule, names) : [],
    history: seasons.filter((s) => s.status === "complete"),
  };
}
async function liveWeek(db: Sql, s: Season, week: number, schedule: Matchup[], names: Record<string, string>): Promise<LiveMatch[]> {
  const matches = schedule.filter((m) => m.week === week), from = weekStart(s, week), endsOn = addDays(from, 6);
  const days = await scoresBetween(db, matches.flatMap((m) => [m.home_id, ...(m.away_id ? [m.away_id] : [])]), from, endsOn);
  const side = (id: string): LiveSide => {
    const got = days.get(id) ?? [], top = [...got].sort((a, b) => b.score - a.score || (a.date < b.date ? -1 : 1)).slice(0, 5);
    return {
      id, name: names[id], total: weekTotal(got.map((d) => d.score)),
      days: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(from, i), hit = got.find((d) => d.date === date);
        return { date, score: hit?.score ?? null, counts: !!hit && top.includes(hit) };
      }),
    };
  };
  return matches.map((m) => ({ home: side(m.home_id), away: m.away_id ? side(m.away_id) : null, week, endsOn }));
}

export interface CompanySummary { id: string; name: string; logo: Company["logo"]; members: number; role: Member["role"]; season: string | null }
export const myCompanies = (sql: Sql, profileId: string) => sql.query<CompanySummary>(
  `select c.id, c.name, c.logo, m.role, (select count(*) from public.company_memberships x where x.company_id = c.id) as members,
     (select 'Season ' || number || case status when 'active' then ', in progress' else ', complete' end
        from public.seasons s where s.company_id = c.id order by number desc limit 1) as season
   from public.company_memberships m join public.companies c on c.id = m.company_id where m.profile_id = $1 order by m.joined_at`, [profileId]);
