import { z } from "zod";
import { createRng } from "../sdk/rng";
import { clampScore, type GameLogic } from "../sdk/types";

/**
 * World units: 900 × 1100, y down. The simulation uses only + - * / and sqrt,
 * which IEEE 754 defines exactly, at a fixed 240 Hz step. The same throw lands
 * the same way on every device and on the server.
 */
export const WORLD = { w: 900, h: 1100, floor: 1020, wall: 884 };
export const BALL = { x: 190, y: 800, r: 26 };
export const TICK_HZ = 240;
const DT = 1 / TICK_HZ, GRAVITY = 2500, MAX_TICKS = TICK_HZ * 3;
export const MAX_SPEED = 2200;
export const DURATION_MS = 60_000;
export const RELOAD_MS = 300;
export const DEPTH = 135;
export const PAR = 45;

export interface Spot { x: number; y: number; half: number; wind: number }
export interface TrashConfig { spots: Spot[] }
export interface TrashLog { shots: { t: number; vx: number; vy: number }[] }

export interface Ball { x: number; y: number; vx: number; vy: number; tick: number; touched: boolean; done: null | "made" | "miss" }
export const launch = (vx: number, vy: number): Ball => ({ x: BALL.x, y: BALL.y, vx, vy, tick: 0, touched: false, done: null });

/** Bin sides, and the shelf it stands on when it isn't on the floor. */
export function segments(s: Spot): [number, number, number, number][] {
  const out: [number, number, number, number][] = [
    [s.x - s.half, s.y, s.x - s.half * 0.76, s.y + DEPTH],
    [s.x + s.half, s.y, s.x + s.half * 0.76, s.y + DEPTH],
  ];
  if (s.y + DEPTH < WORLD.floor - 1) {
    const y = s.y + DEPTH;
    out.push([s.x - s.half - 22, y, s.x + s.half + 22, y], [s.x - s.half - 22, y, s.x - s.half - 22, WORLD.floor]);
  }
  return out;
}

/** Advances one tick in place. Returns true if something was hit. */
export function step(b: Ball, s: Spot, segs: [number, number, number, number][]): boolean {
  const before = b.y;
  b.vx += s.wind * DT; b.vy += GRAVITY * DT;
  b.x += b.vx * DT; b.y += b.vy * DT;
  b.tick++;
  let hit = false;
  if (b.x + BALL.r > WORLD.wall) { b.x = WORLD.wall - BALL.r; if (b.vx > 0) b.vx = -b.vx * 0.55; hit = true; }
  for (const [x1, y1, x2, y2] of segs) {
    const ex = x2 - x1, ey = y2 - y1;
    let u = ((b.x - x1) * ex + (b.y - y1) * ey) / (ex * ex + ey * ey);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const nx = b.x - (x1 + ex * u), ny = b.y - (y1 + ey * u);
    const d2 = nx * nx + ny * ny;
    if (d2 >= BALL.r * BALL.r || d2 === 0) continue;
    const d = Math.sqrt(d2), ux = nx / d, uy = ny / d;
    b.x += ux * (BALL.r - d); b.y += uy * (BALL.r - d);
    const vn = b.vx * ux + b.vy * uy;
    if (vn < 0) { b.vx -= 1.45 * vn * ux; b.vy -= 1.45 * vn * uy; }
    hit = true;
  }
  if (hit) b.touched = true;
  const line = s.y + 38;
  if (before < line && b.y >= line && b.x > s.x - s.half && b.x < s.x + s.half) b.done = "made";
  else if (b.y + BALL.r >= WORLD.floor || b.x < -80 || b.tick >= MAX_TICKS) b.done = "miss";
  return hit;
}

export function simulate(s: Spot, vx: number, vy: number) {
  const b = launch(vx, vy), segs = segments(s);
  while (!b.done) step(b, s, segs);
  return { made: b.done === "made", clean: !b.touched, ms: Math.ceil((b.tick * 1000) / TICK_HZ) };
}
/** 2 for a make, 3 if it touched nothing, +1 from the third make in a row. */
export const pointsFor = (clean: boolean, streak: number) => (clean ? 3 : 2) + (streak >= 3 ? 1 : 0);

export const trashketball: GameLogic<TrashConfig, TrashLog> = {
  id: "trashketball",
  name: "Trashketball",
  tagline: "Office Olympics, event one.",
  description: "Sink as much crumpled paperwork as you can in a minute. The bin moves. So does the air conditioning.",
  instructions: [
    "Pull back anywhere on the screen, aim, and let go.",
    "2 points per shot, 3 if it touches nothing but bin. Three in a row adds a bonus point each.",
    "The bin moves after every make. Watch the fan: it pushes your shot.",
  ],
  controls: "Drag and release. Keyboard: arrows to aim, Space to throw.",
  category: "physics",
  skills: { precision: 0.7, strategy: 0.3 },
  theme: { bg: "#F45050", ink: "#171717", accent: "#FFCE32" },
  durationLabel: "60 sec",
  scoring: "45 points or more is a 100. Shots in the air at the buzzer count.",
  modes: { practice: true, ranked: true },
  pause: "practice-only",
  maxDurationMs: DURATION_MS + 15_000,
  createConfig(seed) {
    const rng = createRng(`trashketball:${seed}`);
    const floorY = WORLD.floor - DEPTH, spots: Spot[] = [];
    for (let i = 0; i < 80; i++) {
      const prev = spots[i - 1];
      let x = 0;
      do x = rng.int(470, 780); while (prev && Math.abs(prev.x - x) < 70);
      const raised = i >= 2 && rng.next() < 0.6;
      spots.push({
        x, y: raised ? floorY - rng.int(4, 14) * 20 : floorY,
        half: i < 3 ? 84 : i < 8 ? 74 : 64,
        wind: i < 4 || rng.next() < 0.35 ? 0 : rng.int(1, 3) * 140 * (rng.next() < 0.5 ? -1 : 1),
      });
    }
    return { spots };
  },
  logSchema: z.object({
    shots: z.array(z.object({
      t: z.number().int().min(0).max(DURATION_MS),
      vx: z.number().int().min(-MAX_SPEED).max(MAX_SPEED), vy: z.number().int().min(-MAX_SPEED).max(MAX_SPEED),
    })).max(80),
  }),
  minElapsedMs: () => DURATION_MS,
  evaluate(config, log) {
    let made = 0, clean = 0, streak = 0, best = 0, points = 0, ready = 0;
    for (const s of log.shots) {
      if (s.t < ready) return { ok: false, reason: "impossible_reaction" };
      if (Math.sqrt(s.vx * s.vx + s.vy * s.vy) > MAX_SPEED + 2) return { ok: false, reason: "too_strong" };
      const r = simulate(config.spots[made], s.vx, s.vy);
      if (r.made) { streak++; made++; if (r.clean) clean++; points += pointsFor(r.clean, streak); best = Math.max(best, streak); }
      else streak = 0;
      ready = s.t + r.ms;
    }
    const n = log.shots.length;
    return {
      ok: true, raw: points, normalized: clampScore((points / PAR) * 100),
      breakdown: [
        { label: "Points", value: String(points) },
        { label: "Shots made", value: `${made} of ${n}` },
        { label: "Nothing but bin", value: String(clean) },
        { label: "Best run", value: String(best) },
      ],
      flags: n >= 15 && clean === n ? ["superhuman_precision"] : [],
    };
  },
};
