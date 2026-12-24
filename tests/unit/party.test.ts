import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { QUESTIONS } from "@/games/water-cooler/questions";
import { DEFAULT_AVATAR } from "@/lib/avatar";
import type { Database } from "@/server/db/types";
import { createRoom, joinRoom, partyCommand, partyState, score, type PartyCommand } from "@/server/domain/party";
import { freshDb } from "./helpers";

let db: Database;
beforeAll(async () => { db = await freshDb(); });
afterAll(() => db.close());
const id = () => ({ identity: randomUUID(), profileId: null });

async function party(n: number, rounds = 3) {
  const who = Array.from({ length: n }, id), code = await createRoom(db, who[0], "Host", DEFAULT_AVATAR, { rounds, seconds: 20 });
  for (let i = 1; i < n; i++) { await joinRoom(db, code, who[i], "Pat", DEFAULT_AVATAR); await partyCommand(db, code, who[i].identity, { do: "ready", ready: true }); }
  return { code, who, see: (i: number) => partyState(db, code, who[i].identity), act: (i: number, c: PartyCommand) => partyCommand(db, code, who[i].identity, c) };
}
const vanish = (code: string, name: string) => db.query("update party_participants set last_seen = now() - interval '1 minute' where display_name = $2 and room_id = (select id from party_rooms where code = $1)", [code, name]);
const expire = (code: string) => db.query("update party_rooms set phase_ends_at = now() - interval '1 second' where code = $1", [code]);

it("has 50+ distinct questions", () => {
  expect(QUESTIONS.length).toBeGreaterThanOrEqual(50);
  expect(new Set(QUESTIONS.map((q) => q.a + q.b)).size).toBe(QUESTIONS.length);
});
it("scores predictions, splits and silence", () => {
  expect(score([{ answer: "a", prediction: "b" }, { answer: "a", prediction: "a" }, { answer: "b", prediction: "a" }])).toEqual({ majority: "a", points: [0, 100, 100] });
  expect(score([{ answer: "a", prediction: "b" }, { answer: "b", prediction: "b" }])).toEqual({ majority: "split", points: [50, 50] });
  expect(score([])).toEqual({ majority: "none", points: [] });
});

describe("Water Cooler", () => {
  it("won't start alone or unready, or for a non-host", async () => {
    const solo = await party(1); await expect(solo.act(0, { do: "start" })).rejects.toMatchObject({ code: "too_few" });
    const p = await party(2); await p.act(1, { do: "ready", ready: false });
    await expect(p.act(0, { do: "start" })).rejects.toMatchObject({ code: "not_ready" });
    await expect(p.act(1, { do: "start" })).rejects.toMatchObject({ code: "host_only" });
  });
  it("hides answers until everyone is in, then plays through to a rematch", async () => {
    const p = await party(3); await p.act(0, { do: "start" });
    for (let round = 1; round <= 3; round++) {
      await p.act(0, { do: "answer", round, answer: "a", prediction: "a" }); await p.act(1, { do: "answer", round, answer: "a", prediction: "b" });
      const peek = await p.see(2);
      expect(peek).toMatchObject({ phase: "question", reveal: null, me: { answer: null } });
      expect(peek.players.map((x) => [x.submitted, x.gained])).toEqual([[true, null], [true, null], [false, null]]);
      expect(JSON.stringify(peek)).not.toContain(p.who[0].identity);
      await p.act(0, { do: "answer", round, answer: "b", prediction: "b" }); // no take-backs
      await p.act(2, { do: "answer", round, answer: "b", prediction: "a" });
      expect(await p.see(2)).toMatchObject({ phase: "reveal", reveal: { a: 2, b: 1, majority: "a" } });
      await p.act(0, { do: "next" });
    }
    const end = await p.see(1); expect(end.phase).toBe("final"); expect(end.players.map((x) => x.score)).toEqual([300, 0, 300]);
    await p.act(0, { do: "rematch" }); expect(await p.see(1)).toMatchObject({ phase: "lobby", gameNumber: 2 });
    expect((await p.see(1)).players.every((x) => x.score === 0)).toBe(true);
  });
  it("lets the server clock close a round, exactly once, and refuses late answers", async () => {
    const p = await party(3); await p.act(0, { do: "start" }); await p.act(0, { do: "answer", round: 1, answer: "a", prediction: "a" });
    await expire(p.code);
    await expect(p.act(1, { do: "answer", round: 1, answer: "a", prediction: "a" })).rejects.toMatchObject({ code: "phase" });
    const seen = await Promise.all([0, 1, 2, 0, 1, 2].map(p.see));
    expect(seen.every((s) => s.phase === "reveal")).toBe(true); expect(seen[5].players[0].score).toBe(100);
    await expire(p.code); await Promise.all([0, 1, 2].map(p.see)); expect(await p.see(0)).toMatchObject({ phase: "question", round: 2 });
  });
  it("doesn't wait for people who have gone, and welcomes them back", async () => {
    const p = await party(3); await p.act(0, { do: "start" }); await vanish(p.code, "Pat 2");
    await p.act(0, { do: "answer", round: 1, answer: "a", prediction: "a" }); await p.act(1, { do: "answer", round: 1, answer: "a", prediction: "a" });
    expect(await p.see(0)).toMatchObject({ phase: "reveal" });
    await joinRoom(db, p.code, p.who[2], "Someone Else", DEFAULT_AVATAR);
    const back = await p.see(2); expect(back.players).toHaveLength(3); expect(back.players[2]).toMatchObject({ name: "Pat 2", online: true });
  });
  it("migrates the host when they vanish or leave, and closes when empty", async () => {
    const p = await party(3); await vanish(p.code, "Host");
    const s = await p.see(1); expect(s.me.host).toBe(true); expect(s.players.filter((x) => x.host)).toHaveLength(1);
    await p.act(1, { do: "leave" }); expect((await p.see(2)).me.host).toBe(true);
    await p.act(2, { do: "leave" }); await p.act(0, { do: "leave" });
    await expect(joinRoom(db, p.code, id(), "Late", DEFAULT_AVATAR)).rejects.toMatchObject({ code: "no_room" });
  });
  it("keeps removed players out", async () => {
    const p = await party(2); await p.act(0, { do: "kick", player: (await p.see(1)).me.id });
    await expect(p.see(1)).rejects.toMatchObject({ code: "not_in_room" }); await expect(joinRoom(db, p.code, p.who[1], "Pat", DEFAULT_AVATAR)).rejects.toMatchObject({ code: "removed" });
  });
});
