import { describe, expect, it } from "vitest";
import { GAMES } from "@/games/registry";
import { createRng } from "@/games/sdk/rng";
import { EMAILS } from "@/games/inbox-zero/emails";
import { inboxZero, scoreSorts } from "@/games/inbox-zero/logic";
import { MAX_LENGTH, mandatoryTraining, stepMs } from "@/games/mandatory-training/logic";
import { applyPath, generatePuzzle, isLegalPath, paperTrail, type PaperLog } from "@/games/paper-trail/logic";
import { ROUND_LIMIT_MS, positionAt, punchIn, roundAccuracy } from "@/games/punch-in/logic";
import { WORLD, launch, segments, simulate, step, trashketball, type Spot } from "@/games/trashketball/logic";

const seeds = Array.from({ length: 60 }, (_, i) => `seed-${i}`);

describe("every game", () => {
  it.each(GAMES.map((g) => [g.id, g] as const))("%s is deterministic and documented", (_id, g) => {
    expect(g.createConfig("a")).toEqual(g.createConfig("a"));
    expect(g.createConfig("a")).not.toEqual(g.createConfig("b"));
    expect(Object.values(g.skills).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(g.instructions.length).toBeGreaterThan(1);
    expect(g.scoring).toBeTruthy();
  });
  it("covers all five skills", () => {
    expect(new Set(GAMES.flatMap((g) => Object.keys(g.skills))).size).toBe(5);
  });
  it("rng is stable across releases (changing it would change live seeds)", () => {
    const r = createRng("clocked-out");
    expect([r.int(0, 999), r.int(0, 999), r.int(0, 999)]).toMatchInlineSnapshot(`
      [
        152,
        495,
        946,
      ]
    `);
  });
});

/** First time the needle is dead centre, after a plausible reaction. */
const perfectStop = (r: Parameters<typeof positionAt>[0]) => {
  let best = 0, err = 1;
  for (let t = 200; t < 5000; t++) { const e = Math.abs(positionAt(r, t) - r.target); if (e < err) { err = e; best = t; } }
  return best;
};

describe("Punch In", () => {
  const config = punchIn.createConfig("x");
  it("keeps the needle on the track and targets reachable", () => {
    for (const s of seeds) for (const r of punchIn.createConfig(s).rounds) {
      expect(r.target - r.halfWidth).toBeGreaterThan(0);
      expect(r.target + r.halfWidth).toBeLessThan(1);
      for (let t = 0; t < 9000; t += 37) { const p = positionAt(r, t); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
    }
  });
  it("gets faster and narrower", () => {
    const r = config.rounds;
    for (let i = 1; i < r.length; i++) { expect(r[i].speed).toBeGreaterThan(r[i - 1].speed); expect(r[i].halfWidth).toBeLessThan(r[i - 1].halfWidth); }
  });
  it("scores perfect near 100 and never punching at 0", () => {
    const perfect = punchIn.evaluate(config, { stops: config.rounds.map(perfectStop) });
    expect(perfect.ok && perfect.normalized).toBeGreaterThanOrEqual(99);
    expect(perfect.ok && perfect.flags).toContain("superhuman_precision");
    expect(punchIn.evaluate(config, { stops: [null, null, null, null, null] })).toMatchObject({ ok: true, normalized: 0 });
  });
  it("is worth 70+ inside the zone and at most 50 outside", () => {
    const r = { speed: 1, offset: 0, target: 0.5, halfWidth: 0.05 };
    expect(roundAccuracy(r, 500)).toBe(100);
    expect(roundAccuracy(r, 549)).toBeGreaterThanOrEqual(70);
    expect(roundAccuracy(r, 552)).toBeLessThanOrEqual(50);
  });
  it("rejects impossible logs and demands real elapsed time", () => {
    expect(punchIn.evaluate(config, { stops: [10, 500, 500, 500, 500] })).toMatchObject({ ok: false });
    expect(punchIn.logSchema.safeParse({ stops: [1, 2] }).success).toBe(false);
    expect(punchIn.logSchema.safeParse({ stops: [500, 500, 500, 500, ROUND_LIMIT_MS + 1] }).success).toBe(false);
    expect(punchIn.minElapsedMs(config, { stops: [1000, 1000, 1000, 1000, null] })).toBe(4000 + ROUND_LIMIT_MS + 4400);
  });
});

describe("Inbox Zero", () => {
  const hasTime = (s: string) => /\b\d{1,2}:\d{2} (AM|PM)\b|\bnoon\b/.test(s);
  it("files every email by its own published rules", () => {
    for (const e of EMAILS) {
      const expected = !e.from.endsWith("@work.biz") ? "junk" : hasTime(e.subject) ? "meetings" : e.from === "hr@work.biz" ? "hr" : "action";
      expect(`${e.subject}: ${e.folder}`).toBe(`${e.subject}: ${expected}`);
    }
    expect(EMAILS.length).toBeGreaterThanOrEqual(60);
  });
  it("uses every email once per game", () => {
    for (const s of seeds) expect(new Set(inboxZero.createConfig(s).queue.map((e) => e.id)).size).toBe(EMAILS.length);
  });
  const config = inboxZero.createConfig("x");
  const play = (n: number, gap: number, wrong = 0) => ({
    sorts: config.queue.slice(0, n).map((e, i) => ({ f: i < wrong ? (e.folder === "hr" ? "junk" as const : "hr" as const) : e.folder, t: (i + 1) * gap })),
  });
  it("scores a strong human near the top and penalises mistakes", () => {
    const strong = inboxZero.evaluate(config, play(32, 1800)), sloppy = inboxZero.evaluate(config, play(32, 1800, 12));
    expect(strong.ok && strong.normalized).toBeGreaterThanOrEqual(95);
    expect(sloppy.ok && strong.ok && sloppy.normalized).toBeLessThan((strong.ok && strong.normalized) as number);
    expect(scoreSorts(config.queue, play(3, 1000, 3).sorts).points).toBe(0);
  });
  it("random clicking scores badly", () => {
    const rng = createRng("monkey");
    const log = { sorts: config.queue.slice(0, 55).map((_, i) => ({ f: rng.pick(["junk", "hr", "action", "meetings"] as const), t: (i + 1) * 1000 })) };
    const r = inboxZero.evaluate(config, log);
    expect(r.ok && r.normalized).toBeLessThan(35);
  });
  it("rejects bot speed and time travel", () => {
    expect(inboxZero.evaluate(config, play(30, 100)).ok).toBe(false);
    expect(inboxZero.evaluate(config, play(30, 250)).ok).toBe(false);
    expect(inboxZero.evaluate(config, { sorts: [{ f: "hr", t: 5000 }, { f: "hr", t: 1000 }] }).ok).toBe(false);
  });
});

describe("Mandatory Training", () => {
  const config = mandatoryTraining.createConfig("x");
  const correct = (len: number) => config.sequence.slice(0, len).map((s, i) => ({ s, t: (i + 1) * 400 }));
  const wrong = { s: (config.sequence[0] + 1) % 6, t: 400 };
  it("never repeats a symbol back to back", () => {
    for (const s of seeds) { const q = mandatoryTraining.createConfig(s).sequence; q.forEach((v, i) => i && expect(v).not.toBe(q[i - 1])); }
  });
  it("scores a perfect run 100", () => {
    const taps = Array.from({ length: MAX_LENGTH - 2 }, (_, i) => correct(i + 3)).flat();
    expect(mandatoryTraining.evaluate(config, { taps })).toMatchObject({ ok: true, raw: 12, normalized: 100, flags: ["perfect_memory"] });
    expect(mandatoryTraining.evaluate(config, { taps: [...taps, wrong] })).toMatchObject({ ok: false, reason: "input_after_end" });
  });
  it("ends on the third mistake and counts completed modules", () => {
    const r = mandatoryTraining.evaluate(config, { taps: [...correct(3), wrong, ...correct(4), wrong, wrong] });
    expect(r).toMatchObject({ ok: true, raw: 2, normalized: 11 });
  });
  it("accepts a first tap that anticipates the unlock, but not machine-gun taps", () => {
    const eager = (gap: number) => [...config.sequence.slice(0, 3).map((s, i) => ({ s, t: 5 + i * gap })), wrong, wrong, wrong];
    expect(mandatoryTraining.evaluate(config, { taps: eager(200) })).toMatchObject({ ok: true, raw: 1 });
    expect(mandatoryTraining.evaluate(config, { taps: eager(20) })).toMatchObject({ ok: false });
  });
  it("rejects unfinished runs, and logs faster than playback", () => {
    expect(mandatoryTraining.evaluate(config, { taps: correct(3) })).toMatchObject({ ok: false, reason: "unfinished" });
    const log = { taps: [wrong, wrong, wrong] };
    expect(mandatoryTraining.minElapsedMs(config, log)).toBe(3 * (700 + 3 * stepMs(3) + 400) + 2 * 900);
  });
});

describe("Paper Trail", () => {
  it("only generates solvable puzzles whose answers fill the grid", () => {
    for (const s of seeds) for (const [size, pairs] of [[5, 5], [6, 6], [7, 7]]) {
      const z = generatePuzzle(createRng(s), size, pairs);
      expect(new Set(z.solution.flat()).size).toBe(size * size);
      let paths: number[][] = z.pairs.map(() => []);
      z.solution.forEach((c, p) => { expect(isLegalPath(z, p, c)).toBe(true); paths = applyPath(paths, p, c); });
      expect(paths).toEqual(z.solution); // nothing was cut, so nothing crossed
    }
  });
  const config = paperTrail.createConfig("x");
  const solve = (perStroke: number): PaperLog => {
    const rng = createRng("paper-trail:x");
    let t = 0;
    const strokes = [5, 6, 7].flatMap((n) => {
      const z = generatePuzzle(rng, n, n);
      const out = z.solution.map((c, p) => ({ p, c, t: (t += perStroke) }));
      t += 1000;
      return out;
    });
    return { strokes, end: strokes[strokes.length - 1].t };
  };
  it("scores quick, clean solutions 100 and slower ones lower", () => {
    expect(paperTrail.evaluate(config, solve(1500))).toMatchObject({ ok: true, normalized: 100 });
    const slow = paperTrail.evaluate(config, solve(8000));
    expect(slow.ok && slow.normalized).toBeGreaterThan(80);
    expect(slow.ok && slow.normalized).toBeLessThan(100);
  });
  it("gives partial credit", () => {
    const full = solve(1500), part = { strokes: full.strokes.slice(0, 3), end: 180_000 };
    const r = paperTrail.evaluate(config, part);
    expect(r.ok && r.normalized).toBe(Math.round(70 * 0.6 * 0.28));
    expect(paperTrail.evaluate(config, { strokes: [], end: 180_000 })).toMatchObject({ ok: true, normalized: 0 });
  });
  it("cuts a trail that gets crossed", () => {
    expect(applyPath([[0, 1, 2, 3], []], 1, [7, 2, 12])).toEqual([[0, 1], [7, 2, 12]]);
    expect(applyPath([[0, 1, 2], []], 1, [6, 1, 11])).toEqual([[], [6, 1, 11]]);
  });
  it("rejects jumps, foreign documents and teleporting", () => {
    const z = config.puzzles[0], a = z.pairs[0].a;
    expect(isLegalPath(z, 0, [a, (a + 12) % 25])).toBe(false);
    expect(isLegalPath(z, 0, [z.pairs[1].a])).toBe(false);
    const full = solve(1500);
    expect(paperTrail.evaluate(config, { ...full, strokes: [full.strokes[1], { ...full.strokes[0], t: 0 }] }).ok).toBe(false);
    expect(paperTrail.evaluate(config, solve(5)).ok).toBe(false);
  });
});

describe("Trashketball", () => {
  /** Searches for a throw that goes in, to prove each spot is makeable. */
  const findShot = (s: Spot) => {
    for (let vy = -900; vy >= -2050; vy -= 50) for (let vx = 150; vx <= 1300; vx += 15) {
      if (vx * vx + vy * vy > 2200 * 2200) continue;
      const r = simulate(s, vx, vy);
      if (r.made && r.clean) return { vx, vy, ms: r.ms };
    }
    return null;
  };
  it("every basket on offer can be made cleanly", () => {
    for (const s of seeds.slice(0, 12)) for (const spot of trashketball.createConfig(s).spots.slice(0, 40)) expect(findShot(spot), JSON.stringify(spot)).not.toBeNull();
  });
  it("replays identically and always ends", () => {
    const spot = trashketball.createConfig("x").spots[4], rng = createRng("t");
    for (let i = 0; i < 300; i++) {
      const v = [rng.int(-1500, 1500), rng.int(-1500, 1500)] as const, a = simulate(spot, ...v);
      expect(simulate(spot, ...v)).toEqual(a);
      expect(a.ms).toBeLessThanOrEqual(3000);
    }
  });
  it("never lets the ball through the side of the bin", () => {
    const spot = { x: 600, y: WORLD.floor - 135, half: 84, wind: 0 }, segs = segments(spot);
    let hitSide = 0;
    for (let vx = 500; vx <= 2000; vx += 25) for (let vy = 0; vy <= 900; vy += 50) {
      const b = launch(vx, vy);
      let below = false;
      while (!b.done) { step(b, spot, segs); if (b.x < 516 && b.x > 440 && b.y > spot.y + 30) below = true; }
      if (below) { hitSide++; expect(b.done).toBe("miss"); }
    }
    expect(hitSide).toBeGreaterThan(50);
  });
  it("scores makes, clean shots and streaks, and ends at par", () => {
    const config = trashketball.createConfig("x");
    let t = 500;
    const shots = config.spots.slice(0, 20).map((s) => { const f = findShot(s)!; const shot = { t, vx: f.vx, vy: f.vy }; t += f.ms + 800; return shot; });
    const r = trashketball.evaluate(config, { shots });
    expect(r).toMatchObject({ ok: true, raw: 3 + 3 + 18 * 4, normalized: 100, flags: ["superhuman_precision"] });
    expect(trashketball.evaluate(config, { shots: [] })).toMatchObject({ ok: true, normalized: 0 });
    expect(trashketball.evaluate(config, { shots: [shots[0], { ...shots[1], t: shots[0].t + 100 }] })).toMatchObject({ ok: false });
    expect(trashketball.evaluate(config, { shots: [{ t: 0, vx: 2200, vy: -2200 }] })).toMatchObject({ ok: false, reason: "too_strong" });
  });
});
