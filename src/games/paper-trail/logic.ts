import { z } from "zod";
import { createRng, type Rng } from "../sdk/rng";
import { clampScore, type GameLogic } from "../sdk/types";

export interface Puzzle { size: number; pairs: { a: number; b: number }[] }
export interface PaperConfig { puzzles: Puzzle[] }
/** One pointer stroke: the full resulting path for pair p. t is ms since the game began. */
export interface Stroke { p: number; c: number[]; t: number }
export interface PaperLog { strokes: Stroke[]; end: number }

export const LIMIT_MS = 180_000;
export const GAP_MS = 1_000;
const SPECS = [
  { size: 5, pairs: 5, weight: 0.28, fast: 14_000, slow: 55_000 },
  { size: 6, pairs: 6, weight: 0.33, fast: 22_000, slow: 75_000 },
  { size: 7, pairs: 7, weight: 0.39, fast: 32_000, slow: 100_000 },
];

export const adjacent = (size: number, a: number, b: number) => {
  const dx = Math.abs((a % size) - (b % size)), dy = Math.abs(Math.floor(a / size) - Math.floor(b / size));
  return dx + dy === 1;
};
const neighbours = (size: number, c: number) =>
  [c - size, c + size, c % size ? c - 1 : -1, c % size < size - 1 ? c + 1 : -1].filter((n) => n >= 0 && n < size * size);

/**
 * Builds a puzzle backwards from its answer: one random path through every cell,
 * cut into pieces. The ends of each piece become a pair, so every puzzle is
 * solvable by construction.
 */
export function generatePuzzle(rng: Rng, size: number, pairs: number): Puzzle & { solution: number[][] } {
  const n = size * size;
  let path = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / size), col = i % size;
    return row * size + (row % 2 ? size - 1 - col : col);
  });
  const shuffle = (times: number) => {
    // Backbite: hook one end onto a neighbour and reverse the loop it makes.
    for (let i = 0; i < times; i++) {
      if (rng.next() < 0.5) path.reverse();
      const at = path.indexOf(rng.pick(neighbours(size, path[0])));
      if (at > 1) path = [...path.slice(0, at).reverse(), ...path.slice(at)];
    }
  };
  shuffle(n * 8);
  for (;;) {
    const lengths = Array<number>(pairs).fill(3);
    for (let left = n - pairs * 3; left > 0; left--) lengths[rng.int(0, pairs - 1)]++;
    const solution: number[][] = [];
    let at = 0;
    for (const len of lengths) { solution.push(path.slice(at, at + len)); at += len; }
    if (solution.every((s) => !adjacent(size, s[0], s[s.length - 1]))) {
      const order = rng.shuffle(solution);
      return { size, solution: order, pairs: order.map((s) => ({ a: s[0], b: s[s.length - 1] })) };
    }
    shuffle(n);
  }
}

export type Paths = number[][];
export const emptyPaths = (z: Puzzle): Paths => z.pairs.map(() => []);
export const isConnected = (z: Puzzle, paths: Paths, p: number) => {
  const c = paths[p], { a, b } = z.pairs[p];
  return c.length > 1 && ((c[0] === a && c[c.length - 1] === b) || (c[0] === b && c[c.length - 1] === a));
};
export const connectedCount = (z: Puzzle, paths: Paths) => z.pairs.filter((_, p) => isConnected(z, paths, p)).length;

export function isLegalPath(z: Puzzle, p: number, c: number[]): boolean {
  const pair = z.pairs[p];
  if (!pair || !c.length || (c[0] !== pair.a && c[0] !== pair.b)) return false;
  if (new Set(c).size !== c.length) return false;
  const far = c[0] === pair.a ? pair.b : pair.a;
  return c.every((cell, i) => {
    if (cell < 0 || cell >= z.size * z.size) return false;
    if (i > 0 && !adjacent(z.size, c[i - 1], cell)) return false;
    if (cell === far && i !== c.length - 1) return false;
    return !z.pairs.some((o, j) => j !== p && (o.a === cell || o.b === cell));
  });
}
/** Lays a path down, cutting back any other trail it crosses. */
export function applyPath(paths: Paths, p: number, c: number[]): Paths {
  const taken = new Set(c);
  return paths.map((path, j) => {
    if (j === p) return c.length > 1 ? c : [];
    const hit = path.findIndex((cell) => taken.has(cell));
    if (hit < 0) return path;
    return hit > 1 ? path.slice(0, hit) : [];
  });
}

interface PuzzleOutcome { connected: number; pairs: number; strokes: number; ms: number }
function replay(config: PaperConfig, log: PaperLog): PuzzleOutcome[] | string {
  const out: PuzzleOutcome[] = [];
  let i = 0, start = 0, last = 0, paths = emptyPaths(config.puzzles[0]), strokes = 0;
  for (const s of log.strokes) {
    const z = config.puzzles[i];
    if (!z) return "input_after_end";
    if (s.t < last || s.t < start || s.t > log.end) return "out_of_order";
    if (!isLegalPath(z, s.p, s.c)) return "illegal_path";
    if (s.t - Math.max(last, start) < s.c.length * 6) return "impossible_reaction";
    paths = applyPath(paths, s.p, s.c);
    strokes++; last = s.t;
    if (connectedCount(z, paths) === z.pairs.length) {
      out.push({ connected: z.pairs.length, pairs: z.pairs.length, strokes, ms: s.t - start });
      i++; start = s.t + GAP_MS; strokes = 0;
      if (config.puzzles[i]) paths = emptyPaths(config.puzzles[i]);
    }
  }
  const z = config.puzzles[i];
  if (z) out.push({ connected: connectedCount(z, paths), pairs: z.pairs.length, strokes, ms: Math.max(0, log.end - start) });
  return out;
}

export function puzzleScore(o: PuzzleOutcome, spec: (typeof SPECS)[number]): number {
  const base = 70 * (o.connected / o.pairs);
  if (o.connected < o.pairs) return base;
  const efficiency = Math.min(1, o.pairs / o.strokes);
  const speed = Math.max(0, Math.min(1, (spec.slow - o.ms) / (spec.slow - spec.fast)));
  return base + 15 * efficiency + 15 * speed;
}

export const paperTrail: GameLogic<PaperConfig, PaperLog> = {
  id: "paper-trail",
  name: "Paper Trail",
  tagline: "Connect everything. Cross nothing.",
  description: "Match each pair of documents without letting two trails cross. Legal is watching.",
  instructions: [
    "Drag from a document to its match. Letters and colors both match.",
    "Trails can't cross. Drawing over one cuts it back.",
    "Three folders in three minutes. Fewer strokes and faster folders score higher.",
  ],
  controls: "Drag with a finger or mouse. Keyboard: arrows to move, Space to pick up and put down.",
  category: "puzzle",
  skills: { strategy: 1 },
  theme: { bg: "#E3C88F", ink: "#171717", accent: "#F45050" },
  durationLabel: "3 min or less",
  scoring: "Each folder: 70% for pairs connected, then 15% for using few strokes and 15% for speed once it's complete. Later folders weigh more.",
  modes: { practice: true, ranked: true },
  pause: "practice-only",
  maxDurationMs: LIMIT_MS + 10_000,
  createConfig(seed) {
    const rng = createRng(`paper-trail:${seed}`);
    return { puzzles: SPECS.map((s) => { const { size, pairs } = generatePuzzle(rng, s.size, s.pairs); return { size, pairs }; }) };
  },
  logSchema: z.object({
    strokes: z.array(z.object({
      p: z.number().int().min(0).max(10), c: z.array(z.number().int().min(0).max(48)).min(1).max(49), t: z.number().int().min(0).max(LIMIT_MS),
    })).max(600),
    end: z.number().int().min(0).max(LIMIT_MS),
  }),
  minElapsedMs: (_c, log) => log.end,
  evaluate(config, log) {
    const outcomes = replay(config, log);
    if (typeof outcomes === "string") return { ok: false, reason: outcomes };
    const total = outcomes.reduce((sum, o, i) => sum + puzzleScore(o, SPECS[i]) * SPECS[i].weight, 0);
    const pairs = outcomes.reduce((s, o) => s + o.connected, 0);
    const allPairs = SPECS.reduce((s, x) => s + x.pairs, 0);
    const solved = outcomes.filter((o) => o.connected === o.pairs);
    return {
      ok: true, raw: Math.round(total * 10) / 10, normalized: clampScore(total),
      breakdown: [
        { label: "Folders closed", value: `${solved.length} of ${SPECS.length}` },
        { label: "Pairs connected", value: `${pairs} of ${allPairs}` },
        { label: "Strokes used", value: String(outcomes.reduce((s, o) => s + o.strokes, 0)) },
        { label: "Time", value: `${(log.end / 1000).toFixed(1)}s` },
      ],
      flags: solved.length === 3 && log.end < 20_000 ? ["superhuman_speed"] : [],
    };
  },
};
