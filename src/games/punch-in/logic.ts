import { z } from "zod";
import { createRng } from "../sdk/rng";
import { clampScore, type GameLogic } from "../sdk/types";

export interface PunchRound {
  /** Track widths per second. */
  speed: number;
  /** Starting phase, 0–2 (a full there-and-back is 2). */
  offset: number;
  target: number;
  halfWidth: number;
}
export interface PunchConfig { rounds: PunchRound[] }
/** Milliseconds into each round when the player punched; null = never did. */
export interface PunchLog { stops: (number | null)[] }

export const ROUND_LIMIT_MS = 10_000;
export const ROUND_GAP_MS = 1100;
const SPEEDS = [0.5, 0.68, 0.88, 1.1, 1.36];
const WIDTHS = [0.075, 0.066, 0.058, 0.05, 0.044];
const FALLOFF = 0.16;

/** Indicator position, 0–1. A pure function of time, so the server can replay it. */
export function positionAt(round: PunchRound, ms: number): number {
  const p = (round.offset + (round.speed * ms) / 1000) % 2;
  return p <= 1 ? p : 2 - p;
}

export function roundAccuracy(round: PunchRound, stop: number | null): number {
  if (stop === null) return 0;
  const error = Math.abs(positionAt(round, stop) - round.target);
  const acc = error <= round.halfWidth
    ? 100 - 30 * (error / round.halfWidth)
    : Math.max(0, 50 * (1 - (error - round.halfWidth) / FALLOFF));
  return Math.round(acc * 10) / 10;
}

export const verdict = (acc: number) =>
  acc >= 97 ? "DEAD ON" : acc >= 85 ? "ON TIME" : acc >= 70 ? "CLOSE ENOUGH" : acc > 0 ? "TARDY" : "NO SHOW";

export const punchIn: GameLogic<PunchConfig, PunchLog> = {
  id: "punch-in",
  name: "Punch In",
  tagline: "Five shifts. One button.",
  description: "Stop the time clock inside the target. It gets faster. You do not.",
  instructions: [
    "A red needle sweeps across the time clock.",
    "Punch when it is inside the yellow zone. Dead centre is worth the most.",
    "Five rounds, each faster and narrower than the last.",
  ],
  controls: "Tap anywhere on the clock, or press Space.",
  category: "timing",
  skills: { precision: 0.6, reflexes: 0.4 },
  theme: { bg: "#FFCE32", ink: "#171717", accent: "#F45050" },
  durationLabel: "30 sec",
  scoring: "Each round scores 70–100 inside the zone and 0–50 just outside it. Your score is the average of all five.",
  modes: { practice: true, ranked: true },
  pause: "practice-only",
  maxDurationMs: 5 * (ROUND_LIMIT_MS + ROUND_GAP_MS) + 10_000,

  createConfig(seed) {
    const rng = createRng(`punch-in:${seed}`);
    let last = 0.5;
    return {
      rounds: SPEEDS.map((speed, i) => {
        let target = last;
        while (Math.abs(target - last) < 0.12) target = 0.14 + rng.next() * 0.72;
        last = target;
        return { speed: speed * (0.95 + rng.next() * 0.1), offset: rng.int(0, 1), target, halfWidth: WIDTHS[i] };
      }),
    };
  },

  logSchema: z.object({
    stops: z.array(z.number().int().min(0).max(ROUND_LIMIT_MS).nullable()).length(SPEEDS.length),
  }),

  minElapsedMs: (_c, log) =>
    log.stops.reduce<number>((sum, s) => sum + (s ?? ROUND_LIMIT_MS), 0) + ROUND_GAP_MS * (log.stops.length - 1),

  evaluate(config, log) {
    if (log.stops.length !== config.rounds.length) return { ok: false, reason: "wrong_round_count" };
    if (log.stops.some((s) => s !== null && s < 60)) return { ok: false, reason: "impossible_reaction" };
    const acc = config.rounds.map((r, i) => roundAccuracy(r, log.stops[i]));
    const raw = Math.round(acc.reduce((a, b) => a + b, 0) * 10) / 10;
    return {
      ok: true,
      raw,
      normalized: clampScore(raw / acc.length),
      breakdown: acc.map((a, i) => ({ label: `Shift ${i + 1}`, value: `${a.toFixed(1)} · ${verdict(a)}` })),
      flags: acc.every((a) => a > 99) ? ["superhuman_precision"] : [],
    };
  },
};
