import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, utcDate } from "@/lib/dates";
import type { Database } from "@/server/db/types";
import { claimGuestScore, dailyStatus, startAttempt, submitAttempt } from "@/server/domain/attempts";
import { challengeFor, seedForDate, type Challenge } from "@/server/domain/daily";
import type { Profile } from "@/server/domain/profiles";
import { settleRankedScore } from "@/server/domain/rewards";
import { backdate, balance, freshDb, hire } from "./helpers";

let db: Database, ch: Challenge;
const LOG = { stops: [1000, 1200, 900, 1100, 1300] };
const asUser = (p: Profile) => ({ profileId: p.id, guestId: null }) as const;
const asGuest = (g: string) => ({ profileId: null, guestId: g }) as const;
const sub = (id: string, who: Parameters<typeof submitAttempt>[3], log: unknown = LOG) =>
  submitAttempt(db, { id: ch.id, date: ch.challenge_date, seed: ch.seed }, id, who, log);

beforeAll(async () => {
  db = await freshDb();
  await db.query("insert into daily_challenges (challenge_date, game_id, seed) values ($1, 'punch-in', 'test')", [utcDate()]);
  ch = await challengeFor(db, utcDate(), "s");
});
afterAll(() => db.close());

async function issued(who: Parameters<typeof startAttempt>[2]) {
  const a = await startAttempt(db, ch, who);
  if ("expired" in a) throw new Error("expired");
  return a.attemptId;
}

describe("daily challenge", () => {
  it("is fixed once written, and its seed depends on the secret", async () => {
    expect((await challengeFor(db, utcDate(), "other")).seed).toBe("test");
    expect(seedForDate("a", "2026-01-01", "g")).not.toBe(seedForDate("b", "2026-01-01", "g"));
  });
});

describe("ranked attempts", () => {
  it("scores on the server, pays once, and treats a resubmission as a duplicate", async () => {
    const p = await hire(db), id = await issued(asUser(p));
    await backdate(db, id, 30);
    const first = await sub(id, asUser(p));
    expect(first).toMatchObject({ status: "scored", result: { ranked: true } });
    expect(first.status === "scored" && first.rewards?.pto).toContainEqual({ label: "Daily Assignment", amount: 25 });
    const paid = await balance(db, p.id);
    const again = await sub(id, asUser(p), { stops: [1, 1, 1, 1, 1].map(() => 2000) });
    expect(again).toMatchObject({ status: "duplicate", rewards: null });
    expect(again.status === "duplicate" && first.status === "scored" && again.result.normalized === first.result.normalized).toBe(true);
    expect(await balance(db, p.id)).toEqual(paid);
    expect(paid.b).toBe(paid.l);
    await expect(startAttempt(db, ch, asUser(p))).rejects.toMatchObject({ code: "already_played" });
  });
  it("survives a burst of simultaneous submissions", async () => {
    const p = await hire(db), id = await issued(asUser(p));
    await backdate(db, id, 30);
    const out = await Promise.all(Array.from({ length: 8 }, () => sub(id, asUser(p))));
    expect(out.filter((o) => o.status === "scored")).toHaveLength(1);
    expect(await db.query("select 1 from scores where profile_id = $1", [p.id])).toHaveLength(1);
    expect(await db.query("select 1 from currency_transactions where profile_id = $1 and reason='daily'", [p.id])).toHaveLength(1);
  });
  it("rejects a log that finished faster than the server clock allows", async () => {
    const p = await hire(db), id = await issued(asUser(p));
    expect(await sub(id, asUser(p))).toEqual({ status: "rejected", reason: "faster_than_possible" });
    await backdate(db, id, 60);
    expect((await sub(id, asUser(p))).status).toBe("rejected"); // no second bite
    expect((await balance(db, p.id)).b).toBe(0);
  });
  it("ignores a client-supplied score and refuses malformed logs without using up the attempt", async () => {
    const p = await hire(db), id = await issued(asUser(p));
    await backdate(db, id, 30);
    await expect(sub(id, asUser(p), { score: 100 })).rejects.toMatchObject({ status: 422 });
    expect((await sub(id, asUser(p), { ...LOG, normalized: 100 })).status).toBe("scored");
  });
  it("won't accept someone else's attempt", async () => {
    const [a, b] = [await hire(db), await hire(db)], id = await issued(asUser(a));
    await expect(sub(id, asUser(b))).rejects.toMatchObject({ status: 404 });
    await expect(sub(id, asGuest(randomUUID()))).rejects.toMatchObject({ status: 404 });
  });
  it("allows one restart, then closes the file", async () => {
    const p = await hire(db), id = await issued(asUser(p));
    expect(await issued(asUser(p))).toBe(id);
    expect(await startAttempt(db, ch, asUser(p))).toEqual({ expired: true });
    expect(await dailyStatus(db, ch, asUser(p))).toMatchObject({ state: "void" });
  });
  it("expires attempts submitted hours later", async () => {
    const p = await hire(db), id = await issued(asUser(p));
    await backdate(db, id, 3 * 3600);
    expect(await sub(id, asUser(p))).toEqual({ status: "rejected", reason: "expired" });
  });
});

describe("guest scores", () => {
  const guestPlay = async () => {
    const g = randomUUID(), id = await issued(asGuest(g));
    await backdate(db, id, 30);
    const r = await sub(id, asGuest(g));
    expect(r).toMatchObject({ status: "scored", rewards: null, result: { ranked: false } });
    return g;
  };
  it("become ranked once, for one account", async () => {
    const g = await guestPlay(), [p, q] = [await hire(db), await hire(db)];
    expect(await claimGuestScore(db, ch, p.id, g)).toMatchObject({ streak: 1 });
    expect(await claimGuestScore(db, ch, p.id, g)).toBeNull();
    expect(await claimGuestScore(db, ch, q.id, g)).toBeNull();
    expect((await balance(db, p.id)).b).toBeGreaterThanOrEqual(25);
    await expect(startAttempt(db, ch, asGuest(g))).rejects.toMatchObject({ code: "already_played" });
  });
  it("can't replace an account's own attempt", async () => {
    const g = await guestPlay(), p = await hire(db);
    await issued(asUser(p));
    expect(await claimGuestScore(db, ch, p.id, g)).toBeNull();
  });
});

describe("streaks and levels", () => {
  it("pays the seven-day bonus on day seven, and level bonuses once each", async () => {
    const p = await hire(db);
    for (let i = 0; i < 8; i++) {
      const r = await db.transaction((tx) => settleRankedScore(tx, p.id, { date: addDays("2026-03-01", i), normalized: 80, durationMs: 1000 }));
      expect(r.streak).toBe(i + 1);
      expect(r.pto.some((x) => x.amount === 150)).toBe(i === 6);
    }
    // 8 dailies, one streak bonus, 1040 XP = level 5 (four level-ups)
    expect(await balance(db, p.id)).toEqual({ b: 8 * 25 + 150 + 400, l: 8 * 25 + 150 + 400 });
  });
});
