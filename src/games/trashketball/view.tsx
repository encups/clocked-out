"use client";
import { useState } from "react";
import { useCanvasGame, type Stage } from "../sdk/canvas";
import { GameClock } from "../sdk/lifecycle";
import type { GameViewProps } from "../sdk/types";
import {
  BALL, DEPTH, DURATION_MS, MAX_SPEED, RELOAD_MS, TICK_HZ, WORLD, launch, pointsFor, segments, step,
  type Ball, type Spot, type TrashConfig, type TrashLog,
} from "./logic";

const INK = "#171717", PAPER = "#FFFEFA", YELLOW = "#FFCE32";
const PULL = 5.2; // launch speed per world unit of drag

export function TrashketballView({ config, paused, reducedMotion, onComplete }: GameViewProps<TrashConfig, TrashLog>) {
  const [hud, setHud] = useState({ points: 0, left: 60, streak: 0 });
  const [call, setCall] = useState("");

  const mount = ({ ctx, canvas, life, size }: Stage) => {
    const clock = new GameClock();
    const shots: TrashLog["shots"] = [];
    let made = 0, points = 0, streak = 0, ball: Ball | null = null, launchedAt = 0, readyAt = 0, shownLeft = 60, over = false;
    let spot = config.spots[0], segs = segments(spot), slide = { from: spot, at: -1000 };
    let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
    let keyAim: { angle: number; power: number } | null = null;
    let ghost: (Ball & { life: number }) | null = null, trail: [number, number][] = [], thud = 0;
    clock.start();

    const scale = () => Math.min(size.w / WORLD.w, size.h / WORLD.h);
    const aim = () => {
      let vx = 0, vy = 0;
      if (drag) { vx = -drag.dx * PULL; vy = -drag.dy * PULL; }
      else if (keyAim) { vx = Math.cos(keyAim.angle) * keyAim.power; vy = -Math.sin(keyAim.angle) * keyAim.power; }
      const v = Math.hypot(vx, vy), k = v > MAX_SPEED ? MAX_SPEED / v : 1;
      return { vx: Math.round(vx * k), vy: Math.round(vy * k), power: Math.min(1, v / MAX_SPEED) };
    };
    const ready = () => !ball && !over && clock.running && clock.elapsed() >= readyAt && clock.elapsed() < DURATION_MS;
    const shoot = () => {
      const { vx, vy, power } = aim();
      if (!ready() || power < 0.12) return;
      launchedAt = Math.round(clock.elapsed());
      shots.push({ t: launchedAt, vx, vy });
      ball = launch(vx, vy); trail = [];
    };

    life.on<PointerEvent>(canvas, "pointerdown", (e) => {
      if (drag || e.button > 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      keyAim = null;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    life.on<PointerEvent>(canvas, "pointermove", (e) => {
      if (drag?.id !== e.pointerId) return;
      drag.dx = (e.clientX - drag.x) / scale(); drag.dy = (e.clientY - drag.y) / scale();
    });
    life.on<PointerEvent>(canvas, "pointerup", (e) => { if (drag?.id === e.pointerId) { shoot(); drag = null; } });
    life.on(canvas, "pointercancel", () => { drag = null; });
    life.on<KeyboardEvent>(window, "keydown", (e) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) return;
      e.preventDefault();
      if (!keyAim) { keyAim = { angle: 1.05, power: 1500 }; if (e.code === "Space") return; }
      if (e.code === "ArrowLeft") keyAim.angle = Math.min(2.6, keyAim.angle + 0.02);
      if (e.code === "ArrowRight") keyAim.angle = Math.max(0.1, keyAim.angle - 0.02);
      if (e.code === "ArrowUp") keyAim.power = Math.min(MAX_SPEED, keyAim.power + 25);
      if (e.code === "ArrowDown") keyAim.power = Math.max(400, keyAim.power - 25);
      if (e.code === "Space" && !e.repeat) shoot();
    });

    life.loop((_now, dt) => {
      const t = clock.elapsed();
      if (clock.running) {
        if (ball) {
          const due = Math.floor(((t - launchedAt) / 1000) * TICK_HZ);
          while (!ball.done && ball.tick < due) {
            if (step(ball, spot, segs)) thud = 1;
            if (ball.tick % 8 === 0) trail.push([ball.x, ball.y]);
          }
          if (ball.done) {
            readyAt = Math.ceil(launchedAt + (ball.tick * 1000) / TICK_HZ) + RELOAD_MS;
            if (ball.done === "made") {
              streak++; made++;
              const gain = pointsFor(!ball.touched, streak);
              points += gain;
              setCall(`${ball.touched ? "Counts" : "Nothing but bin"}, +${gain}`);
              slide = { from: spot, at: t };
              spot = config.spots[made]; segs = segments(spot);
            } else { streak = 0; setCall("Missed"); }
            ghost = { ...ball, life: 1 }; ball = null; trail = [];
            setHud({ points, left: shownLeft, streak });
          }
        }
        const left = Math.max(0, Math.ceil((DURATION_MS - t) / 1000));
        if (left !== shownLeft) { shownLeft = left; setHud({ points, left, streak }); }
        if (t >= DURATION_MS && !ball && !over) { over = true; onComplete({ shots }); }
        if (ghost) { ghost.life -= dt / 260; if (ghost.life <= 0) ghost = null; }
      }
      thud = Math.max(0, thud - dt / 120);
      const k = reducedMotion ? 1 : Math.min(1, (t - slide.at) / 220), ease = 1 - (1 - k) * (1 - k);
      const view: Spot = { ...spot, x: slide.from.x + (spot.x - slide.from.x) * ease, y: slide.from.y + (spot.y - slide.from.y) * ease };
      paint(ctx, size, scale(), { spot: view, ball, ghost, trail, thud: reducedMotion ? 0 : thud, t, aim: (drag && Math.hypot(drag.dx, drag.dy) > 8) || keyAim ? aim() : null, waiting: !ball && t >= readyAt });
    });
    return { setPaused: (p: boolean) => { drag = null; if (p) clock.stop(); else clock.start(); } };
  };
  const ref = useCanvasGame(mount, paused);
  return (
    <div className="relative h-full w-full select-none overflow-hidden" data-testid="trash-surface">
      <canvas ref={ref} className="block h-full w-full touch-none" role="img" aria-label="An office with a wastebasket. Drag back and release to throw, or use the arrow keys and Space." />
      <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-2xl items-start justify-between p-3">
        <p className="border-2 border-ink bg-sheet px-3 py-1"><span className="font-display text-4xl leading-none" data-testid="points">{hud.points}</span> <span className="font-cond font-bold">PTS</span></p>
        <p className="mt-1 bg-ink px-3 py-1 font-display text-xl text-paper" aria-live="polite" style={{ visibility: call ? "visible" : "hidden" }}>{call || "Ready"}{hud.streak >= 3 ? `, ${hud.streak} straight` : ""}</p>
        <p className={`border-2 border-ink px-3 py-1 font-display text-4xl leading-none tabular-nums ${hud.left <= 10 ? "bg-yellow" : "bg-sheet"}`} role="timer" aria-label={`${hud.left} seconds left`}>{hud.left}</p>
      </div>
    </div>
  );
}

interface Scene {
  spot: Spot; ball: Ball | null; ghost: (Ball & { life: number }) | null; trail: [number, number][]; thud: number; t: number;
  aim: { vx: number; vy: number; power: number } | null; waiting: boolean;
}
const CRUMPLE = [1, 0.86, 1.05, 0.9, 1.02, 0.84, 1, 0.92, 1.06];

function paint(ctx: CanvasRenderingContext2D, { w, h }: { w: number; h: number }, k: number, s: Scene) {
  const ox = (w - WORLD.w * k) / 2, oy = h - WORLD.h * k;
  const L = -ox / k, R = (w - ox) / k, T = -oy / k; // visible world bounds
  ctx.fillStyle = "#F45050"; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(k, k);
  ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.strokeStyle = INK; ctx.lineWidth = 6;

  // Room
  ctx.fillStyle = "#E03F40"; ctx.fillRect(L, 560, R - L, WORLD.floor - 560);
  ctx.fillStyle = INK; ctx.fillRect(L, 554, R - L, 6);
  ctx.fillStyle = "#6E211D"; ctx.fillRect(L, WORLD.floor, R - L, 400);
  ctx.fillStyle = INK; ctx.fillRect(L, WORLD.floor - 14, R - L, 14);
  ctx.fillStyle = "#1B2747"; ctx.fillRect(330, 190, 330, 270);
  ctx.fillStyle = YELLOW;
  for (const [x, y] of [[372, 330], [396, 330], [372, 366], [470, 300], [470, 336], [494, 372], [590, 350], [614, 350], [590, 386]]) ctx.fillRect(x, y, 14, 20);
  ctx.strokeRect(330, 190, 330, 270); line(ctx, [[495, 190], [495, 460]]);
  ctx.fillStyle = PAPER; ctx.fillRect(316, 460, 358, 16); ctx.strokeRect(316, 460, 358, 16);
  ctx.fillRect(66, 230, 170, 210); ctx.strokeRect(66, 230, 170, 210);
  ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.font = "50px Anton"; ctx.fillText("AIM", 151, 316); ctx.fillText("LOWER", 151, 374);
  ctx.font = "700 22px 'Barlow Condensed'"; ctx.fillText("MANAGEMENT", 151, 416);
  ctx.fillStyle = INK; ctx.fillRect(WORLD.wall, T, 8, WORLD.floor - T);

  // Desk the ball launches from
  ctx.fillStyle = "#C98A4B"; ctx.fillRect(L, 850, 300 - L, 30); ctx.strokeRect(L - 10, 850, 310 - L, 30);
  ctx.fillStyle = "#A66C34"; ctx.fillRect(236, 880, 40, WORLD.floor - 880); ctx.strokeRect(236, 880, 40, WORLD.floor - 880);

  fan(ctx, s.spot.wind, s.t);
  bin(ctx, s.spot, "back", s.thud);

  if (s.aim) {
    const p = { x: BALL.x, y: BALL.y, vx: s.aim.vx, vy: s.aim.vy };
    ctx.fillStyle = PAPER;
    for (let i = 1; i <= 11; i++) {
      for (let j = 0; j < 7; j++) { p.vx += s.spot.wind / 240; p.vy += 2500 / 240; p.x += p.vx / 240; p.y += p.vy / 240; }
      ctx.beginPath(); ctx.arc(p.x, p.y, 9 - i * 0.5, 0, 7); ctx.fill();
    }
    ctx.fillStyle = INK; ctx.fillRect(BALL.x - 90, 900, 180, 26);
    ctx.fillStyle = YELLOW; ctx.fillRect(BALL.x - 86, 904, 172 * s.aim.power, 18);
  }
  ctx.fillStyle = "rgba(255,254,250,.5)";
  for (const [x, y] of s.trail.slice(-9)) { ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); }
  if (s.ghost) { ctx.globalAlpha = Math.max(0, s.ghost.life); wad(ctx, s.ghost.x, s.ghost.y + (s.ghost.done === "made" ? (1 - s.ghost.life) * 50 : 0), s.ghost.tick); ctx.globalAlpha = 1; }
  if (s.ball) wad(ctx, s.ball.x, s.ball.y, s.ball.tick);
  else if (s.waiting) wad(ctx, BALL.x - (s.aim ? s.aim.vx * 0.012 : 0), BALL.y - (s.aim ? s.aim.vy * 0.012 : 0), 0);
  bin(ctx, s.spot, "front", s.thud);
  ctx.restore();
}
function line(ctx: CanvasRenderingContext2D, pts: number[][]) {
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
}
function wad(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tick * 0.035);
  const pts = CRUMPLE.map((r, i) => { const a = (i / CRUMPLE.length) * Math.PI * 2; return [Math.cos(a) * r * BALL.r, Math.sin(a) * r * BALL.r]; });
  ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath();
  ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 5; ctx.stroke();
  ctx.lineWidth = 3; line(ctx, [pts[1], [2, -4], pts[4]]); line(ctx, [[2, -4], pts[7]]); line(ctx, [[-8, 8], pts[3]]);
  ctx.restore();
}
function bin(ctx: CanvasRenderingContext2D, s: Spot, part: "back" | "front", thud: number) {
  const b = s.half * 0.76, y2 = s.y + DEPTH, wob = Math.sin(thud * 20) * thud * 4;
  ctx.save(); ctx.translate(wob, 0); ctx.lineWidth = 6;
  if (part === "back") {
    if (y2 < WORLD.floor - 1) {
      const x = s.x - s.half - 22, bw = s.half * 2 + 44, bh = WORLD.floor - y2;
      ctx.fillStyle = "#8F8C84"; ctx.fillRect(x, y2, bw, bh); ctx.strokeRect(x, y2, bw, bh);
      const n = Math.max(1, Math.round(bh / 95));
      for (let i = 0; i < n; i++) { const dy = y2 + (bh / n) * i; ctx.strokeRect(x + 10, dy + 10, bw - 20, bh / n - 20); line(ctx, [[s.x - 18, dy + bh / n / 2], [s.x + 18, dy + bh / n / 2]]); }
    }
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.half, 13, 0, 0, 7); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(s.x - s.half, s.y);
    ctx.ellipse(s.x, s.y, s.half, 13, 0, Math.PI, 0, true);
    ctx.lineTo(s.x + b, y2); ctx.lineTo(s.x - b, y2); ctx.closePath();
    ctx.fillStyle = YELLOW; ctx.fill(); ctx.stroke();
    ctx.lineWidth = 4;
    for (const f of [-0.6, -0.2, 0.2, 0.6]) line(ctx, [[s.x + f * s.half, s.y + 18], [s.x + f * b, y2 - 4]]);
    for (const f of [0.38, 0.72]) { const hw = s.half + (b - s.half) * f; line(ctx, [[s.x - hw, s.y + DEPTH * f], [s.x + hw, s.y + DEPTH * f]]); }
  }
  ctx.restore();
}
function fan(ctx: CanvasRenderingContext2D, wind: number, t: number) {
  const x = 760, y = 250;
  ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(x, y, 52, 0, 7); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate((t / 1000) * (wind / 40));
  ctx.fillStyle = wind ? "#4169E1" : "#8F8C84";
  for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.beginPath(); ctx.ellipse(0, -24, 12, 21, 0.4, 0, 7); ctx.fill(); }
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.font = "700 26px 'Barlow Condensed'";
  if (!wind) { ctx.fillText("FAN OFF", x, y + 88); return; }
  const n = Math.round(Math.abs(wind) / 140), dir = Math.sign(wind);
  for (let i = 0; i < n; i++) {
    const cx = x + (i - (n - 1) / 2) * 34;
    ctx.beginPath(); ctx.moveTo(cx - 12 * dir, y + 68); ctx.lineTo(cx + 14 * dir, y + 84); ctx.lineTo(cx - 12 * dir, y + 100); ctx.closePath();
    ctx.fillStyle = PAPER; ctx.fill(); ctx.lineWidth = 5; ctx.stroke();
  }
}
