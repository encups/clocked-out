import { z } from "zod";
import { createRng } from "../sdk/rng";
import { clampScore, type GameLogic } from "../sdk/types";

export const SYMBOLS = ["Mug", "Clock", "Memo", "Stapler", "Weight", "Plant"] as const;
export const START_LENGTH = 3, MAX_LENGTH = 14, MAX_STRIKES = 2;
export interface TrainingConfig { sequence: number[] }
/** `t` counts from the moment the symbols unlock, within each module attempt. */
export interface TrainingLog { taps: { s: number; t: number }[] }

/** Playback gets brisker as sequences grow. */
export const stepMs = (length: number) => Math.max(400, 720 - (length - START_LENGTH) * 32);
export const LEAD_IN_MS = 700;
export const OUTCOME_MS = 900;
export const TAP_LIMIT_MS = 6_000;
const MIN_TAP_MS = 70;
const playbackMs = (length: number) => LEAD_IN_MS + stepMs(length) * length;

export interface Progress {
  length: number; index: number; strikes: number; completed: number; over: boolean;
  /** Total real time the attempt must have taken so far. */
  clockMs: number; lastTap: number;
}
export const initialProgress = (): Progress =>
  ({ length: START_LENGTH, index: 0, strikes: 0, completed: 0, over: false, clockMs: playbackMs(START_LENGTH), lastTap: 0 });

export type TapOutcome = "step" | "module" | "strike" | "over";
/** One tap. s = -1 records a timeout. Shared by the view and the server replay. */
export function applyTap(c: TrainingConfig, p: Progress, s: number, t: number): { next: Progress; outcome: TapOutcome } {
  const clockMs = p.clockMs + Math.max(0, t - p.lastTap);
  if (c.sequence[p.index] === s) {
    if (p.index + 1 < p.length) return { next: { ...p, index: p.index + 1, clockMs, lastTap: t }, outcome: "step" };
    const completed = p.completed + 1, over = p.length >= MAX_LENGTH;
    const length = over ? p.length : p.length + 1;
    return {
      next: { ...p, completed, over, length, index: 0, lastTap: 0, clockMs: clockMs + (over ? 0 : OUTCOME_MS + playbackMs(length)) },
      outcome: over ? "over" : "module",
    };
  }
  const strikes = p.strikes + 1, over = strikes > MAX_STRIKES;
  return {
    next: { ...p, strikes, over, index: 0, lastTap: 0, clockMs: clockMs + (over ? 0 : OUTCOME_MS + playbackMs(p.length)) },
    outcome: over ? "over" : "strike",
  };
}

const MODULES = MAX_LENGTH - START_LENGTH + 1;

export const mandatoryTraining: GameLogic<TrainingConfig, TrainingLog> = {
  id: "mandatory-training",
  name: "Mandatory Training",
  tagline: "Repeat after us.",
  description: "Watch the training slide, then repeat the sequence. One more item every time. There will be a quiz. This is the quiz.",
  instructions: [
    "Watch the office supplies light up in order.",
    "Repeat the order. Each module adds one more to the end.",
    "Two mistakes are forgiven. The third ends your training.",
  ],
  controls: "Tap the symbols, or press 1 to 6.",
  category: "memory",
  skills: { memory: 1 },
  theme: { bg: "#26C281", ink: "#171717", accent: "#FFCE32" },
  durationLabel: "1 to 3 min",
  scoring: `${MODULES} modules, from ${START_LENGTH} to ${MAX_LENGTH} symbols. Each is worth an equal share of 100, and each mistake costs 3.`,
  modes: { practice: true, ranked: true },
  pause: "practice-only",
  maxDurationMs: 15 * 60_000,

  createConfig(seed) {
    const rng = createRng(`mandatory-training:${seed}`);
    const sequence: number[] = [];
    while (sequence.length < MAX_LENGTH) {
      const s = rng.int(0, SYMBOLS.length - 1);
      if (s !== sequence.at(-1)) sequence.push(s); // repeats are hard to see, not hard to remember
    }
    return { sequence };
  },
  logSchema: z.object({
    taps: z.array(z.object({ s: z.number().int().min(-1).max(SYMBOLS.length - 1), t: z.number().int().min(0).max(MAX_LENGTH * TAP_LIMIT_MS + 1000) })).max(400),
  }),
  minElapsedMs(config, log) {
    let p = initialProgress();
    for (const tap of log.taps) p = applyTap(config, p, tap.s, tap.t).next;
    return p.clockMs;
  },
  evaluate(config, log) {
    let p = initialProgress();
    for (const { s, t } of log.taps) {
      if (p.over) return { ok: false, reason: "input_after_end" };
      if (p.index > 0 && s !== -1 && t - p.lastTap < MIN_TAP_MS) return { ok: false, reason: "impossible_reaction" };
      p = applyTap(config, p, s, t).next;
    }
    if (!p.over) return { ok: false, reason: "unfinished" };
    return {
      ok: true, raw: p.completed,
      normalized: clampScore((p.completed / MODULES) * 100 - Math.min(p.strikes, MAX_STRIKES) * (p.completed ? 3 : 0)),
      breakdown: [
        { label: "Modules completed", value: `${p.completed} of ${MODULES}` },
        { label: "Longest sequence", value: p.completed ? String(START_LENGTH + p.completed - 1) : "None" },
        { label: "Mistakes", value: String(p.strikes) },
      ],
      flags: p.completed === MODULES && p.strikes === 0 ? ["perfect_memory"] : [],
    };
  },
};
