import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { decide, roundRobin, standings, weekTotal } from "@/lib/schedule";
import type { Database } from "@/server/db/types";
import { companyByCode, companyView, createCompany, finalizeCompany, joinCompany, leaveCompany, removeMember, resetInvite, startSeason, transferCompany } from "@/server/domain/companies";
import type { Profile } from "@/server/domain/profiles";
import { balance, freshDb, hire } from "./helpers";

describe("schedule", () => {
  it.each([2, 3, 4, 5, 7, 8, 11, 12])("%i players: everyone meets once, with one bye each if odd", (n) => {
    const ps = Array.from({ length: n }, (_, i) => `p${i}`), s = roundRobin(ps);
    const met = s.filter((m) => m.away).map((m) => [m.home, m.away].sort().join());
    expect(new Set(met).size).toBe((n * (n - 1)) / 2); expect(met.length).toBe((n * (n - 1)) / 2);
    const weeks = Math.max(...s.map((m) => m.week));
    for (let w = 1; w <= weeks; w++) expect(s.filter((m) => m.week === w).flatMap((m) => [m.home, m.away]).filter(Boolean).sort()).toEqual([...ps].sort());
    for (const p of ps) expect(s.filter((m) => !m.away && m.home === p)).toHaveLength(n % 2);
  });
  it("counts the best five and applies tie rules", () => {
    expect(weekTotal([10, 90, 80, 70, 60, 50, 40])).toBe(350);
    const h = [90, 50, 50, 50, 50, 40], a = [70, 60, 60, 50, 50, 45];
    expect(decide(h, a, "tie")).toBe("tie"); expect(decide(h, a, "best_single")).toBe("home"); expect(decide(h, a, "sixth_score")).toBe("away");
    expect(decide([], [], "tie")).toBe("no_contest"); expect(decide([0], [], "tie")).toBe("home");
  });
  it("byes neither help nor hurt", () => {
    const t = standings(["a", "b", "c"], [
      { home_id: "a", away_id: "b", home_score: 300, away_score: 200, result: "home" }, { home_id: "c", away_id: null, home_score: null, away_score: null, result: "bye" },
      { home_id: "c", away_id: "b", home_score: 350, away_score: 100, result: "home" }, { home_id: "a", away_id: null, home_score: null, away_score: null, result: "bye" }]);
    expect(t.map((r) => [r.id, r.wins, r.losses, r.played])).toEqual([["c", 1, 0, 1], ["a", 1, 0, 1], ["b", 0, 2, 2]]);
  });
});

describe("companies", () => {
  let db: Database, boss: Profile, bob: Profile, eve: Profile, id: string;
  const logo = { mark: 0, color: 0 }, START = "2026-01-05";
  const code = async () => (await db.query<{ c: string }>("select invite_code as c from companies where id=$1", [id]))[0].c;
  const post = async (p: Profile, date: string, n: number) => {
    const ch = (await db.query<{ id: string }>(`insert into daily_challenges (challenge_date, game_id, seed) values ($1,'punch-in','s')
      on conflict (challenge_date) do update set seed = 's' returning id`, [date]))[0].id;
    const a = (await db.query<{ id: string }>("insert into game_attempts (challenge_id, game_id, profile_id, status) values ($1,'punch-in',$2,'scored') returning id", [ch, p.id]))[0].id;
    await db.query("insert into scores (attempt_id, game_id, challenge_date, profile_id, raw_score, normalized) values ($1,'punch-in',$2,$3,$4,$5)", [a, date, p.id, n, n]);
  };
  beforeAll(async () => {
    db = await freshDb();
    [boss, bob, eve] = [await hire(db, "Boss"), await hire(db, "Bob"), await hire(db, "Eve")];
    id = await createCompany(db, boss.id, { name: "Initrode", logo });
    await joinCompany(db, bob.id, (await code()).toLowerCase());
  });
  afterAll(() => db.close());

  it("joins once and hides itself from outsiders", async () => {
    expect(await joinCompany(db, bob.id, await code())).toBe(id);
    expect((await companyByCode(db, await code()))!.members).toBe(2);
    expect(await companyView(db, id, eve.id, START)).toBeNull();
    await expect(joinCompany(db, eve.id, "ZZZZZZ")).rejects.toMatchObject({ code: "bad_code" });
  });
  it("keeps commissioner powers with the commissioner", async () => {
    await expect(startSeason(db, bob.id, id, 1, START)).rejects.toMatchObject({ code: "forbidden" });
    await expect(removeMember(db, bob.id, id, boss.id)).rejects.toMatchObject({ code: "forbidden" });
    await expect(startSeason(db, eve.id, id, 1, START)).rejects.toMatchObject({ code: "not_found" });
    await expect(leaveCompany(db, boss.id, id)).rejects.toMatchObject({ code: "commissioner" });
    const old = await code(); await resetInvite(db, boss.id, id); expect(await code()).not.toBe(old);
  });
  it("runs a season: live scores, one payout per win, a champion", async () => {
    await startSeason(db, boss.id, id, 2, START);
    await expect(startSeason(db, boss.id, id, 1, START)).rejects.toMatchObject({ code: "active" });
    for (let i = 0; i < 7; i++) await post(boss, addDays(START, i), 50 + i);
    await post(bob, START, 100); await post(bob, addDays(START, 7), 90);
    const live = (await companyView(db, id, bob.id, addDays(START, 6)))!;
    expect(live.live[0].endsOn).toBe(addDays(START, 6));
    const side = [live.live[0].home, live.live[0].away!].find((s) => s.id === boss.id)!;
    expect(side.total).toBe(270); expect(side.days.filter((d) => d.counts)).toHaveLength(5);
    expect(live.schedule.every((m) => m.result === null)).toBe(true); // last day still open

    await Promise.all([1, 2, 3].map(() => finalizeCompany(db, id, addDays(START, 7))));
    expect(await db.query("select 1 from currency_transactions where reason='matchup_win' and profile_id=$1", [boss.id])).toHaveLength(1);
    const after = await balance(db, boss.id);
    await finalizeCompany(db, id, addDays(START, 8));
    expect(await balance(db, boss.id)).toEqual(after); expect(after.b).toBe(after.l);

    const end = (await companyView(db, id, boss.id, addDays(START, 14)))!;
    expect(end.season!.status).toBe("complete"); expect(end.table.map((t) => [t.name, t.wins])).toEqual([["Boss", 1], ["Bob", 1]]);
    expect(end.history[0].champion).toBe("Boss"); // level on wins, ahead on average
  });
  it("transfers, then lets the old boss leave, then dissolves", async () => {
    await transferCompany(db, boss.id, id, bob.id);
    await leaveCompany(db, boss.id, id);
    expect((await companyView(db, id, bob.id, "2026-02-01"))!.me.role).toBe("commissioner");
    await leaveCompany(db, bob.id, id);
    expect(await db.query("select 1 from companies where id=$1", [id])).toHaveLength(0);
  });
});
