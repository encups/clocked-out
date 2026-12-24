import type { ComponentType } from "react";
import type { ZodType } from "zod";

export type GameId = "punch-in" | "inbox-zero" | "mandatory-training" | "paper-trail" | "trashketball";
export type Skill = "reflexes" | "memory" | "precision" | "strategy" | "knowledge";
export type Category = "timing" | "sorting" | "memory" | "puzzle" | "physics";

export interface BreakdownLine { label: string; value: string }

export type Evaluation =
  | { ok: true; raw: number; normalized: number; breakdown: BreakdownLine[]; flags: string[] }
  | { ok: false; reason: string };

/**
 * The isomorphic half of a game: no DOM, no clock, no Math.random.
 * The browser uses it for instant feedback, the server to decide the score.
 */
export interface GameLogic<Config, Log> {
  id: GameId;
  name: string;
  tagline: string;
  description: string;
  instructions: string[];
  controls: string;
  category: Category;
  /** How a score feeds employee ratings. Weights sum to 1. */
  skills: Partial<Record<Skill, number>>;
  theme: { bg: string; ink: string; accent: string };
  durationLabel: string;
  scoring: string;
  modes: { practice: boolean; ranked: boolean };
  /** Ranked attempts never pause: the clock belongs to the server. */
  pause: "practice-only";
  /** Longest a legitimate attempt can take, including animations. */
  maxDurationMs: number;
  createConfig(seed: string): Config;
  logSchema: ZodType<Log>;
  /** The least real time that must have passed for this log to be possible. */
  minElapsedMs(config: Config, log: Log): number;
  /** Replays the log. Must reject any log that could not have happened. */
  evaluate(config: Config, log: Log): Evaluation;
}

/** The browser half: draws a config, takes input, produces a log. */
export interface GameViewProps<Config, Log> {
  config: Config;
  paused: boolean;
  reducedMotion: boolean;
  onComplete: (log: Log) => void;
}
export type GameView<Config, Log> = ComponentType<GameViewProps<Config, Log>>;

export const clampScore = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
