"use client";
import { useEffect, useRef } from "react";
import { Lifecycle } from "./lifecycle";

export interface Stage {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  life: Lifecycle;
  /** Current CSS-pixel size; read every frame, it changes on rotate/resize. */
  size: { w: number; h: number };
}
export interface CanvasGame { setPaused(paused: boolean): void }

/** Mounts an imperative canvas game and guarantees its teardown. */
export function useCanvasGame(mount: (stage: Stage) => CanvasGame, paused: boolean) {
  const ref = useRef<HTMLCanvasElement>(null);
  const game = useRef<CanvasGame | null>(null);
  const mountOnce = useRef(mount);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const life = new Lifecycle();
    const size = { w: 0, h: 0 };
    const fit = () => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      size.w = canvas.clientWidth;
      size.h = canvas.clientHeight;
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    life.add(() => ro.disconnect());
    game.current = mountOnce.current({ ctx, canvas, life, size });
    return () => { game.current = null; life.dispose(); };
  }, []);

  useEffect(() => { game.current?.setPaused(paused); }, [paused]);
  return ref;
}
