"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { useCanvasGame, type Stage } from "@/games/sdk/canvas";
import { GameClock, eventTime } from "@/games/sdk/lifecycle";
import { positionAt, roundAccuracy, verdict, type PunchRound } from "@/games/punch-in/logic";

const DEMO: PunchRound = { speed: 0.55, offset: 0, target: 0.64, halfWidth: 0.07 };

/** The hero is the product: one real round of Punch In, playable on arrival. */
export function LandingClock({ dailyName }: { dailyName: string }) {
  const [run, setRun] = useState(0);
  const [score, setScore] = useState<number | null>(null);
  return (
    <div className="border-[3px] border-ink bg-ink p-3 text-paper" style={{ borderRadius: 6 }}>
      <Dial key={run} onStop={setScore} />
      <div className="mt-3 flex min-h-[4.5rem] items-center gap-4 bg-paper px-4 py-2 text-ink" aria-live="polite">
        {score === null
          ? <p><span className="font-display text-2xl uppercase">Stop the needle in the yellow.</span></p>
          : <><span className="font-display text-6xl leading-none">{Math.round(score)}</span>
            <p className="leading-snug"><b className="font-display text-xl font-normal">{verdict(score)}.</b><br />
              <button type="button" className="link" onClick={() => { setScore(null); setRun(run + 1); }}>Try again</button> or <Link href="/play/daily" className="link">play today&apos;s {dailyName}</Link></p></>}
      </div>
    </div>
  );
}

function Dial({ onStop }: { onStop: (score: number) => void }) {
  const [stopped, setStopped] = useState(false);
  const mount = useCallback(({ ctx, canvas, life, size }: Stage) => {
    const clock = new GameClock();
    let stop: number | null = null;
    clock.start();
    const punch = (e: Event) => {
      if (stop !== null) return;
      stop = Math.round(clock.elapsed(eventTime(e)));
      setStopped(true);
      onStop(roundAccuracy(DEMO, stop));
    };
    const button = canvas.parentElement!.querySelector("button")!;
    life.on<PointerEvent>(canvas, "pointerdown", (e) => { if (e.pointerType === "mouse") punch(e); });
    life.on(button, "pointerdown", punch);
    life.on(button, "click", punch); // keyboard and assistive tech
    life.loop((now) => draw(ctx, size, positionAt(DEMO, stop ?? clock.elapsed(now)), stop !== null));
    return { setPaused: (p: boolean) => (p ? clock.stop() : clock.start()) };
  }, [onStop]);
  const ref = useCanvasGame(mount, false);
  return (
    <div>
      <canvas ref={ref} className="block h-36 w-full bg-paper md:h-52" role="img" aria-label="A needle sweeping across a time clock" />
      <button type="button" disabled={stopped} className="btn btn-yellow mt-3 w-full !min-h-16 !text-3xl" style={{ "--key-side": "#9a7a10" } as React.CSSProperties}>Punch in</button>
    </div>
  );
}

function draw(ctx: CanvasRenderingContext2D, { w, h }: { w: number; h: number }, pos: number, stopped: boolean) {
  ctx.clearRect(0, 0, w, h);
  const x = 22, tw = w - 44, y = h * 0.3, th = h * 0.4;
  ctx.fillStyle = "#E4DFD0"; ctx.fillRect(x, y, tw, th);
  const hit = stopped && Math.abs(pos - DEMO.target) <= DEMO.halfWidth;
  ctx.fillStyle = hit ? "#26C281" : "#FFCE32";
  ctx.fillRect(x + (DEMO.target - DEMO.halfWidth) * tw, y, DEMO.halfWidth * 2 * tw, th);
  ctx.strokeStyle = "#171717"; ctx.lineWidth = 3;
  ctx.strokeRect(x, y, tw, th);
  ctx.strokeRect(x + (DEMO.target - DEMO.halfWidth) * tw, y, DEMO.halfWidth * 2 * tw, th);
  ctx.fillStyle = "#171717";
  for (let i = 0; i <= 40; i++) ctx.fillRect(x + (i / 40) * tw - 1, y + th + 7, 2, i % 5 ? 6 : 14);
  const nx = x + pos * tw;
  ctx.fillStyle = "#F45050"; ctx.fillRect(nx - 3, y - 12, 6, th + 22);
  ctx.beginPath(); ctx.moveTo(nx - 15, y - 26); ctx.lineTo(nx + 15, y - 26); ctx.lineTo(nx, y - 4); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2.5; ctx.stroke();
}
