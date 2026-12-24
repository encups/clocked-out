"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameClock, Lifecycle } from "../sdk/lifecycle";
import type { GameViewProps } from "../sdk/types";
import {
  LEAD_IN_MS, MAX_LENGTH, MAX_STRIKES, OUTCOME_MS, START_LENGTH, SYMBOLS, TAP_LIMIT_MS,
  applyTap, initialProgress, stepMs, type TrainingConfig, type TrainingLog,
} from "./logic";

const INK = "#171717", S = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const COLORS = ["#4169E1", "#FFCE32", "#F6F4EE", "#F45050", "#A9A49A", "#8FE3BE"];
const ART: ReactNode[] = [
  <g key="mug"><path d="M20 22H54V68H20Z" fill="#FFFEFA" {...S} /><path d="M54 32H68V54H54" fill="none" {...S} /><path d="M30 14q-5-5 0-10M42 14q-5-5 0-10" fill="none" {...S} /></g>,
  <g key="clock"><circle cx="40" cy="40" r="30" fill="#FFFEFA" {...S} /><path d="M40 20V42L54 52" fill="none" {...S} /></g>,
  <g key="memo"><path d="M18 8H50L62 20V72H18Z" fill="#FFCE32" {...S} /><path d="M28 32H52M28 44H52M28 56H42" fill="none" {...S} /></g>,
  <g key="stapler"><path d="M6 64H74V52H22L70 30L62 16L6 44Z" fill="#FFFEFA" {...S} /></g>,
  <g key="weight"><path d="M28 24V10H52V24" fill="none" {...S} /><path d="M20 24H60L72 70H8Z" fill="#FFCE32" {...S} /></g>,
  <g key="plant"><path d="M40 44Q10 42 14 14Q42 16 40 44Q42 8 68 14Q70 42 40 44Z" fill="#26C281" {...S} /><path d="M22 46H58L53 74H27Z" fill="#F45050" {...S} /></g>,
];
type Mode = "watch" | "repeat" | "right" | "wrong";

export function MandatoryTrainingView({ config, paused, reducedMotion, onComplete }: GameViewProps<TrainingConfig, TrainingLog>) {
  const [progress, setProgress] = useState(initialProgress);
  const [mode, setMode] = useState<Mode>("watch");
  const [lit, setLit] = useState<number | null>(null);
  const engine = useRef<{ tap(s: number): void; pause(p: boolean): void } | null>(null);
  const done = useRef(onComplete);
  useEffect(() => { done.current = onComplete; });

  useEffect(() => {
    // One clock drives everything, so pausing freezes playback mid-symbol.
    const life = new Lifecycle(), clock = new GameClock();
    const taps: TrainingLog["taps"] = [];
    let p = initialProgress(), at: Mode = "watch", shown: number | null = null, flash = 0;
    clock.start();
    const enter = (m: Mode) => { at = m; clock.reset(); setMode(m); };
    const light = (s: number | null) => { if (s !== shown) { shown = s; setLit(s); } };
    const tap = (s: number) => {
      if (at !== "repeat" || p.over || !clock.running) return;
      const t = Math.round(clock.elapsed());
      // Debounce between taps only: the first tap may land the instant symbols unlock.
      if (s !== -1 && p.index > 0 && t - p.lastTap < 90) return;
      taps.push({ s, t });
      const { next, outcome } = applyTap(config, p, s, t);
      p = next; setProgress(next);
      if (s >= 0) { light(s); flash = t + 170; }
      if (outcome !== "step") enter(outcome === "module" || (outcome === "over" && next.strikes <= MAX_STRIKES) ? "right" : "wrong");
    };
    engine.current = { tap, pause: (v) => (v ? clock.stop() : clock.start()) };
    life.loop(() => {
      const t = clock.elapsed();
      if (at === "watch") {
        const step = stepMs(p.length), i = Math.floor((t - LEAD_IN_MS) / step);
        if (t < LEAD_IN_MS) light(null);
        else if (i >= p.length) { light(null); enter("repeat"); }
        else light((t - LEAD_IN_MS) % step < step * 0.72 ? config.sequence[i] : null);
      } else if (at === "repeat") {
        if (shown !== null && t > flash) light(null);
        if (t - p.lastTap > TAP_LIMIT_MS) tap(-1);
      } else {
        if (t > 200) light(null);
        if (t >= OUTCOME_MS) {
          if (p.over) { life.dispose(); done.current({ taps }); } else enter("watch");
        }
      }
    });
    life.on<KeyboardEvent>(window, "keydown", (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= SYMBOLS.length && !e.repeat) { e.preventDefault(); tap(n - 1); }
    });
    return () => { engine.current = null; life.dispose(); };
  }, [config]);
  useEffect(() => { engine.current?.pause(paused); }, [paused]);

  const headline = { watch: "Watch", repeat: "Repeat", right: "Correct", wrong: progress.over ? "Training over" : "Incorrect" }[mode];
  const shownLength = mode === "right" && !progress.over ? progress.length - 1 : progress.length;
  return (
    <div className="mx-auto flex h-full max-w-xl select-none flex-col justify-center gap-4 p-4" data-testid="training-surface" data-mode={mode} data-lit={lit ?? ""}>
      <div className="border-[3px] border-ink bg-paper">
        <div className="h-3 bg-ink" />
        <div className="flex items-end justify-between px-4 pb-3 pt-3">
          <div>
            <p className="font-semibold">Module {shownLength - START_LENGTH + 1} of {MAX_LENGTH - START_LENGTH + 1}</p>
            <h2 className={`text-5xl ${mode === "wrong" ? "text-red-deep" : mode === "right" ? "text-green-deep" : ""}`} aria-live="assertive">{headline}</h2>
          </div>
          <div className="text-right">
            <p className="font-semibold">Mistakes left</p>
            <p className="font-display text-3xl" aria-label={`${Math.max(0, MAX_STRIKES - progress.strikes)} mistakes left`}>{Math.max(0, MAX_STRIKES - progress.strikes)}</p>
          </div>
        </div>
        <div className="flex h-4 gap-1 border-t-[3px] border-ink bg-manila p-[3px]" aria-hidden="true">
          {Array.from({ length: shownLength }, (_, i) => (
            <span key={i} className={`h-full flex-1 ${mode === "right" || (mode === "repeat" && i < progress.index) ? "bg-green-deep" : "bg-ink/20"}`} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3">
        {SYMBOLS.map((name, i) => {
          const on = lit === i;
          return (
            <button key={name} type="button" aria-label={name} aria-disabled={mode !== "repeat"} data-symbol={i}
              onPointerDown={(e) => { e.preventDefault(); engine.current?.tap(i); }}
              onClick={(e) => { if (e.detail === 0) engine.current?.tap(i); }}
              className={`relative aspect-[1.15] touch-none border-[3px] border-ink max-[419px]:aspect-[1.35] ${reducedMotion ? "" : "transition-transform duration-75"} ${on ? "z-10 outline-[6px] outline-ink" : ""} ${on && !reducedMotion ? "scale-[1.05]" : ""}`}
              style={{ background: on ? "#FFFEFA" : COLORS[i], borderRadius: 4, filter: mode === "watch" && !on ? "saturate(.55) brightness(.82)" : undefined }}>
              <svg viewBox="0 0 80 80" className="mx-auto h-[68%]" aria-hidden="true">{ART[i]}</svg>
              <span className="absolute bottom-1 left-2 font-cond text-base font-bold text-ink">{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
