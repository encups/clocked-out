import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/server/db/types";
import { utcDate } from "@/lib/dates";
import { startAttempt, submitAttempt } from "@/server/domain/attempts";
import { challengeFor } from "@/server/domain/daily";
import { companyByCode, createCompany, joinCompany, type Company } from "@/server/domain/companies";
import { buyItem } from "@/server/domain/store";
import { backdate, balance, freshDb, hire } from "./helpers";

/** Real races on Postgres (`npm run test:pg`); PGlite runs the same calls one at a time. */
let db: Database;
beforeAll(async () => { db = await freshDb(); });
afterAll(() => db.close());
const all = <T>(n: number, f: (i: number) => Promise<T>) => Promise.allSettled(Array.from({ length: n }, (_, i) => f(i)));
const won = (r: PromiseSettledResult<unknown>[]) => r.filter((x) => x.status === "fulfilled").length;

it("scores and pays a ranked attempt once when ten submissions race", async () => {
  const p = await hire(db), who = { profileId: p.id, guestId: null };
  await db.query("insert into public.daily_challenges (challenge_date, game_id, seed) values ($1,'punch-in','race')", [utcDate()]);
  const ch = await challengeFor(db, utcDate(), "s");
  const starts = await all(5, () => startAttempt(db, ch, who)); // double-tapped Start
  const ids = new Set(starts.flatMap((s) => (s.status === "fulfilled" && "attemptId" in s.value ? [s.value.attemptId] : [])));
  expect(ids.size).toBeLessThanOrEqual(1);
  const id = (await db.query<{ id: string }>("select id from public.game_attempts where profile_id = $1", [p.id]))[0].id;
  await db.query("update public.game_attempts set status = 'issued' where id = $1", [id]);
  await backdate(db, id, 30);
  const r = await all(10, () => submitAttempt(db, { id: ch.id, date: ch.challenge_date, seed: ch.seed }, id, who, { stops: [1000, 1200, 900, 1100, 1300] }));
  expect(won(r)).toBe(10);
  expect(r.filter((x) => x.status === "fulfilled" && x.value.status === "scored")).toHaveLength(1);
  expect(await db.query("select 1 from public.scores where profile_id = $1", [p.id])).toHaveLength(1);
  expect(await db.query("select 1 from public.currency_transactions where profile_id = $1 and reason = 'daily'", [p.id])).toHaveLength(1);
});
it("never overspends when two purchases race for the same balance", async () => {
  const p = await hire(db);
  await db.query("select public.award_pto($1, 60, 'adjustment', 'x')", [p.id]);
  await all(8, (i) => buyItem(db, p.id, i % 2 ? "bg-carpet" : "color-red"));
  const { b, l } = await balance(db, p.id);
  expect([b, l]).toEqual([10, 10]);
  expect(await db.query("select 1 from public.user_inventory where profile_id = $1", [p.id])).toHaveLength(1);
});
it("does not let a rush of joiners exceed the member limit", async () => {
  const boss = await hire(db), id = await createCompany(db, boss.id, { name: "Rush", logo: { mark: 0, color: 0 } });
  const { invite_code } = (await db.query<Company>("select * from public.companies where id = $1", [id]))[0];
  const people: { id: string }[] = [];
  for (let i = 0; i < 15; i++) people.push(await hire(db));
  expect(won(await all(15, (i) => joinCompany(db, people[i].id, invite_code)))).toBe(11);
  expect(await companyByCode(db, invite_code)).toBeTruthy();
  expect(await db.query("select 1 from public.company_memberships where company_id = $1", [id])).toHaveLength(12);
});
