"use client";
import { useEffect, useRef, useState } from "react";
import { GameClock, Lifecycle } from "./lifecycle";

/**
 * A pausable game clock for DOM-based games. Ticks React at ~10Hz and calls
 * onEnd exactly once. `elapsed()` is precise at any moment.
 */
export function useTimed(durationMs: number, paused: boolean, onEnd: () => void) {
  const [clock] = useState(() => new GameClock());
  const [now, setNow] = useState(0);
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => { if (paused) clock.stop(); else clock.start(); }, [clock, paused]);
  useEffect(() => {
    const life = new Lifecycle();
    let shown = -1;
    const stop = life.loop(() => {
      const t = clock.elapsed();
      const slot = Math.floor(t / 100);
      if (slot !== shown) { shown = slot; setNow(Math.min(t, durationMs)); }
      if (t >= durationMs) { stop(); end.current(); }
    });
    return () => { life.dispose(); clock.stop(); };
  }, [clock, durationMs]);
  return { now, elapsed: () => Math.min(durationMs, Math.round(clock.elapsed())) };
}
