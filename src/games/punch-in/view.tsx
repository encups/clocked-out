"use client";
import { useState } from "react";
import { useCanvasGame, type Stage } from "../sdk/canvas";
import { GameClock, eventTime } from "../sdk/lifecycle";
import type { GameViewProps } from "../sdk/types";
import { ROUND_GAP_MS, ROUND_LIMIT_MS, positionAt, roundAccuracy, verdict, type PunchConfig, type PunchLog } from "./logic";

const INK = "#171717", YELLOW = "#FFCE32", RED = "#F45050", GREEN = "#26C281", PAPER = "#F6F4EE";

export function PunchInView({ config, paused, reducedMotion, onComplete }: GameViewProps<PunchConfig, PunchLog>) {
  const [accs, setAccs] = useState<number[]>([]);

  const mount = ({ ctx, canvas, life, size }: Stage) => {
    const clock = new GameClock();
    const stops: (number | null)[] = [];
    let round = 0, phase: "sweep" | "shown" | "done" = "sweep", gap = 0, shake = 0, frozen = 0, isPaused = false;
    clock.start();

    const punch = (ms: number | null) => {
      if (phase !== "sweep" || isPaused) return;
      const stop = ms === null ? null : Math.min(ROUND_LIMIT_MS, Math.max(0, Math.round(ms)));
      if (stop !== null && stop < 60) return;
      stops.push(stop);
      frozen = positionAt(config.rounds[round], stop ?? ROUND_LIMIT_MS);
      setAccs((a) => [...a, roundAccuracy(config.rounds[round], stop)]);
      phase = "shown"; gap = 0; shake = reducedMotion ? 0 : 1;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(18);
    };
    const next = () => {
      if (round + 1 >= config.rounds.length) {
        phase = "done";
        onComplete({ stops });
        return;
      }
      round++; phase = "sweep"; clock.reset();
    };

    life.on<PointerEvent>(canvas.parentElement!, "pointerdown", (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      punch(clock.elapsed(eventTime(e)));
    });
    life.on<KeyboardEvent>(window, "keydown", (e) => {
      if (e.code !== "Space" && e.code !== "Enter") return;
      e.preventDefault();
      if (!e.repeat) punch(clock.elapsed(eventTime(e)));
    });

    life.loop((now, dt) => {
      if (!isPaused) {
        if (phase === "sweep" && clock.elapsed(now) >= ROUND_LIMIT_MS) punch(null);
        if (phase === "shown" && (gap += dt) >= ROUND_GAP_MS) next();
      }
      shake = Math.max(0, shake - dt / 180);
      const r = config.rounds[round];
      const pos = phase === "sweep" ? positionAt(r, clock.elapsed(now)) : frozen;
      const acc = phase === "sweep" ? null : roundAccuracy(r, stops[round]);
      draw(ctx, size, { pos, target: r.target, half: r.halfWidth, acc, round, shake });
    });
    return {
      setPaused(p: boolean) {
        isPaused = p;
        if (p) clock.stop(); else clock.start();
      },
    };
  };
  const ref = useCanvasGame(mount, paused);

  return (
    <div className="flex h-full w-full touch-none select-none flex-col bg-yellow" data-testid="punch-surface">
      <canvas ref={ref} className="min-h-0 w-full flex-1" role="img" aria-label="Time clock with a needle sweeping across a track. Press Space to punch when it is inside the target zone." />
      <div className="mx-auto w-full max-w-xl px-4 pb-4">
        <ol className="grid grid-cols-5 border-2 border-ink bg-sheet" aria-label="Time card">
          {config.rounds.map((_, i) => (
            <li key={i} className="border-r-2 border-ink px-1 py-1.5 text-center last:border-r-0">
              <span className="form-label block">Shift {i + 1}</span>
              <span className={`font-display text-2xl leading-tight ${accs[i] === undefined ? "text-ink/25" : accs[i] >= 70 ? "text-ink" : "text-red-deep"}`}>
                {accs[i] === undefined ? "--" : Math.round(accs[i])}
              </span>
            </li>
          ))}
        </ol>
        <button type="button" tabIndex={-1} className="btn btn-ink mt-3 w-full !min-h-16 !text-3xl">Punch</button>
        <p className="sr-only" aria-live="polite">
          {accs.length > 0 && `Shift ${accs.length}: ${verdict(accs[accs.length - 1])}, ${Math.round(accs[accs.length - 1])} points`}
        </p>
      </div>
    </div>
  );
}

interface Frame { pos: number; target: number; half: number; acc: number | null; round: number; shake: number }

function draw(ctx: CanvasRenderingContext2D, { w, h }: { w: number; h: number }, f: Frame) {
  ctx.clearRect(0, 0, w, h);
  const bw = Math.min(w - 24, 620), bh = Math.min(h - 28, w < 500 ? 500 : 400);
  const x = (w - bw) / 2, y = (h - bh) / 2 + f.shake * 5;

  // Machine body
  ctx.fillStyle = "rgba(23,23,23,.18)";
  ctx.fillRect(x + 8, (h - bh) / 2 + 10, bw, bh);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = "#2a2a28";
  ctx.fillRect(x + 6, y + 6, bw - 12, 34);
  for (const [bx, by] of [[14, 14], [bw - 14, 14], [14, bh - 14], [bw - 14, bh - 14]]) {
    ctx.fillStyle = "#55534d"; ctx.beginPath(); ctx.arc(x + bx, y + by + (by < 20 ? 9 : 0), 4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = YELLOW;
  ctx.font = "600 15px 'Barlow Condensed'";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`SHIFT ${f.round + 1} OF 5`, x + bw / 2, y + 24);

  // Readout
  const face = { x: x + 14, y: y + 50, w: bw - 28, h: bh - 64 };
  ctx.fillStyle = PAPER;
  ctx.fillRect(face.x, face.y, face.w, face.h);
  const big = Math.min(face.h * 0.34, face.w * 0.2, 96);
  ctx.font = `${big}px Anton`;
  ctx.fillStyle = f.acc === null ? "rgba(23,23,23,.13)" : f.acc >= 70 ? INK : "#C42B2B";
  ctx.fillText(f.acc === null ? "PUNCH IN" : verdict(f.acc), x + bw / 2, face.y + face.h * 0.27);

  // Track
  const tx = face.x + 18, tw = face.w - 36, th = Math.max(46, face.h * 0.26), ty = face.y + face.h * 0.54;
  ctx.fillStyle = "#E4DFD0"; ctx.fillRect(tx, ty, tw, th);
  const zone = { x: tx + (f.target - f.half) * tw, w: f.half * 2 * tw };
  ctx.fillStyle = f.acc !== null && f.acc >= 70 ? GREEN : YELLOW;
  ctx.fillRect(zone.x, ty, zone.w, th);
  ctx.fillStyle = INK; ctx.fillRect(tx + f.target * tw - 1, ty, 2, th);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.strokeRect(zone.x, ty, zone.w, th);
  ctx.strokeRect(tx, ty, tw, th);
  for (let i = 0; i <= 40; i++) {
    const len = i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 5;
    ctx.fillRect(tx + (i / 40) * tw - 0.75, ty + th + 5, 1.5, len);
  }

  // Needle
  const nx = tx + f.pos * tw;
  ctx.fillStyle = RED;
  ctx.fillRect(nx - 2.5, ty - 14, 5, th + 22);
  ctx.beginPath(); ctx.moveTo(nx - 13, ty - 24); ctx.lineTo(nx + 13, ty - 24); ctx.lineTo(nx, ty - 5); ctx.closePath();
  ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
}
