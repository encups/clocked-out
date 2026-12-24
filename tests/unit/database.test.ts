import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/server/db/types";
import type { Profile } from "@/server/domain/profiles";
import { awardPto } from "@/server/domain/rewards";
import { TITLE_TEXT, CARD_COLORS } from "@/lib/cosmetics";
import { balance, freshDb, hire } from "./helpers";

let db: Database, a: Profile, b: Profile;
beforeAll(async () => { db = await freshDb(); a = await hire(db); b = await hire(db); });
afterAll(() => db.close());

const buy = async (p: string, item: string) => (await db.query<{ r: string }>("select purchase_item($1,$2) as r", [p, item]))[0].r;
/** Runs SQL exactly as a browser holding the public key would. */
const asClient = (role: "anon" | "authenticated", uid: string | null, sql: string) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
  await tx.query(`set local role ${role}`);
  return tx.query(sql);
});

describe("economy", () => {
  it("awards each reference once", async () => {
    expect(await awardPto(db, a.id, 100, "daily", "d1")).toBe(true);
    expect(await awardPto(db, a.id, 100, "daily", "d1")).toBe(false);
    expect(await balance(db, a.id)).toEqual({ b: 100, l: 100 });
  });
  it("sells once, refuses overdrafts, and keeps ledger and balance equal", async () => {
    expect(await buy(a.id, "bg-gold")).toBe("insufficient");
    const burst = await Promise.all([1, 2, 3].map(() => buy(a.id, "badge-mug")));
    expect(burst.sort()).toEqual(["ok", "owned", "owned"]);
    expect(await balance(db, a.id)).toEqual({ b: 50, l: 50 });
    expect(await buy(a.id, "nope")).toBe("unavailable");
  });
  it("can't go negative or rewrite the ledger", async () => {
    await expect(db.query("update profiles set pto_balance = -1 where id=$1", [a.id])).rejects.toThrow();
    await expect(db.query("update currency_transactions set amount = 9999")).rejects.toThrow(/append-only/);
  });
  it("only lets players equip what they own, in the right slot", async () => {
    await expect(db.query("insert into equipped_cosmetics values ($1,'badge','badge-trophy')", [a.id])).rejects.toThrow();
    await expect(db.query("insert into equipped_cosmetics values ($1,'border','badge-mug')", [a.id])).rejects.toThrow();
    await db.query("insert into equipped_cosmetics values ($1,'badge','badge-mug')", [a.id]);
  });
  it("stocks at least 20 items and has artwork for titles and colors", async () => {
    const items = await db.query<{ id: string; slot: string }>("select id, slot from cosmetic_items");
    expect(items.length).toBeGreaterThanOrEqual(20);
    for (const i of items) {
      if (i.slot === "title") expect(TITLE_TEXT[i.id]).toBeTruthy();
      if (i.slot === "color") expect(CARD_COLORS[i.id]).toBeTruthy();
    }
  });
});

describe("row-level security", () => {
  it("is on for every public table", async () => {
    expect(await db.query("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where nspname='public' and relkind='r' and not relrowsecurity")).toEqual([]);
  });
  it("shows players only their own records", async () => {
    expect(await asClient("authenticated", a.id, "select id from profiles")).toEqual([{ id: a.id }]);
    expect(await asClient("authenticated", b.id, "select * from currency_transactions")).toEqual([]);
    expect((await asClient("authenticated", a.id, "select * from currency_transactions")).length).toBeGreaterThan(0);
  });
  it.each([
    "select seed from daily_challenges", "select * from game_attempts", "select * from party_responses",
    "select stripe_customer_id from subscription_entitlements", "select * from stripe_events",
    "update profiles set pto_balance = 1000000", "insert into scores (attempt_id) values (gen_random_uuid())",
    "insert into user_inventory (profile_id, item_id) values (auth.uid(), 'bg-gold')", "delete from memos",
    "select award_pto(auth.uid(), 1000, 'daily', 'hax')", "select purchase_item(auth.uid(), 'bg-gold')",
  ])("denies clients: %s", async (sql) => {
    await expect(asClient("authenticated", a.id, sql)).rejects.toThrow(/permission denied/);
    await expect(asClient("anon", null, sql)).rejects.toThrow(/permission denied/);
  });
  it("lets anyone read the catalogue", async () => {
    expect((await asClient("anon", null, "select id from games")).length).toBe(5);
  });
});
