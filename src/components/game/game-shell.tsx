"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { gameById } from "@/games/registry";
import { practiceSeed } from "@/games/sdk/rng";
import type { BreakdownLine, GameId } from "@/games/sdk/types";
import { VIEWS } from "@/games/views";
import { recordPracticeBest } from "@/lib/device-store";
import { grade } from "@/lib/grade";
import { shareText } from "@/lib/share";
import { shortDate } from "@/lib/dates";
import type { RewardSummary } from "@/server/domain/rewards";
import { ClockIcon } from "../brand/wordmark";
import { Countdown, LocalResetTime } from "../ui/countdown";
import { Icon } from "../ui/icons";
import { GameCover } from "./cover";

interface Result {
  normalized: number; raw: number; breakdown: BreakdownLine[]; ranked: boolean;
  rewards: RewardSummary | null; newBest?: boolean;
}
type Phase =
  | { at: "briefing"; error?: string }
  | { at: "starting" }
  | { at: "countdown" | "playing"; seed: string; attemptId: string | null; run: number }
  | { at: "filing"; attemptId: string; log: unknown; error?: string }
  | { at: "result"; result: Result }
  | { at: "void"; reason: string };

export interface GameShellProps {
  gameId: GameId; mode: "daily" | "practice"; signedIn: boolean; date: string; resetAt: number;
  initial: { state: "open" } | { state: "in_progress"; canResume: boolean } | { state: "done"; result: Omit<Result, "rewards"> } | { state: "void"; reason: string };
}

const VOID_COPY: Record<string, string> = {
  expired: "Today's attempt was started and never finished, so it has been closed.",
  faster_than_possible: "That finished faster than time allows. The score was not accepted.",
  impossible_reaction: "Those inputs were faster than a human. The score was not accepted.",
};

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message ?? "The connection dropped."), { code: data.error as string | undefined });
  return data;
}

export function GameShell({ gameId, mode, signedIn, date, resetAt, initial }: GameShellProps) {
  const game = gameById(gameId)!;
  const View = VIEWS[gameId];
  const reducedMotion = useReducedMotion() ?? false;
  const [paused, setPaused] = useState(false);
  const [phase, setPhase] = useState<Phase>(
    initial.state === "done" ? { at: "result", result: { ...initial.result, rewards: null } }
      : initial.state === "void" ? { at: "void", reason: initial.reason } : { at: "briefing" });
  const runs = useRef(0);
  const daily = mode === "daily";

  const start = useCallback(async () => {
    setPaused(false);
    const run = ++runs.current;
    if (!daily) return setPhase({ at: "countdown", seed: practiceSeed(), attemptId: null, run });
    setPhase({ at: "starting" });
    try {
      const a = await post("/api/attempts", {});
      setPhase({ at: "countdown", seed: a.seed, attemptId: a.attemptId, run });
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "attempt_expired") setPhase({ at: "void", reason: "expired" });
      else setPhase({ at: "briefing", error: (e as Error).message });
    }
  }, [daily]);

  const file = useCallback(async (attemptId: string, log: unknown) => {
    setPhase({ at: "filing", attemptId, log });
    try {
      const out = await post(`/api/attempts/${attemptId}/submit`, { log });
      if (out.status === "rejected") setPhase({ at: "void", reason: out.reason });
      else setPhase({ at: "result", result: { ...out.result, rewards: out.rewards } });
    } catch (e) { setPhase({ at: "filing", attemptId, log, error: (e as Error).message }); }
  }, []);

  const complete = useCallback((seed: string, attemptId: string | null, log: unknown) => {
    if (attemptId) return void file(attemptId, log);
    const v = game.evaluate(game.createConfig(seed), log);
    if (!v.ok) return setPhase({ at: "void", reason: v.reason });
    setPhase({ at: "result", result: { ...v, ranked: false, rewards: null, newBest: recordPracticeBest(gameId, v.normalized) } });
  }, [file, game, gameId]);

  // Practice pauses itself when the tab is hidden. Ranked runs on.
  const inPlay = phase.at === "playing";
  useEffect(() => {
    if (daily || !inPlay) return;
    const hide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [daily, inPlay]);

  const live = phase.at === "playing" || phase.at === "countdown";
  return (
    <div className="flex h-dvh flex-col overflow-hidden" style={{ background: game.theme.bg }}>
      <header className="on-dark flex h-14 shrink-0 items-center gap-3 bg-ink px-3 text-paper">
        <Link href={daily ? "/desk" : "/arcade"} className="flex h-11 items-center gap-2 font-cond text-lg font-bold hover:text-yellow" aria-label={daily ? "Leave and go to Desk" : "Leave and go to Arcade"}>
          <ClockIcon className="size-8" /><span className="hidden sm:inline">{daily ? "Desk" : "Arcade"}</span>
        </Link>
        <h1 className="flex-1 truncate text-center text-xl">{game.name}</h1>
        {!daily && inPlay
          ? <button type="button" onClick={() => setPaused(true)} className="grid size-11 place-items-center hover:text-yellow" aria-label="Pause"><Icon name="pause" /></button>
          : <span className="min-w-11 text-right font-cond text-base font-bold text-yellow">{daily ? (signedIn ? "Ranked" : "Guest") : "Practice"}</span>}
      </header>
      <main className={`relative min-h-0 flex-1 ${live ? "" : "overflow-y-auto"}`}>
        {(phase.at === "briefing" || phase.at === "starting") && (
          <Briefing gameId={gameId} daily={daily} signedIn={signedIn} date={date} busy={phase.at === "starting"}
            resuming={initial.state === "in_progress"} error={phase.at === "briefing" ? phase.error : undefined} onStart={start} />
        )}
        {live && (
          <PlayArea key={phase.run} seed={phase.seed} counting={phase.at === "countdown"} paused={paused} reducedMotion={reducedMotion}
            createConfig={game.createConfig} View={View}
            onReady={() => setPhase({ ...phase, at: "playing" })}
            onComplete={(log) => complete(phase.seed, phase.attemptId, log)} />
        )}
        {paused && inPlay && (
          <div className="absolute inset-0 z-20 grid place-content-center gap-4 bg-ink/95 p-6 text-center text-paper on-dark">
            <h2 className="text-5xl">On break</h2>
            <button type="button" autoFocus className="btn btn-yellow" onClick={() => setPaused(false)}>Back to work</button>
            <button type="button" className="btn btn-paper" onClick={start}>Start over</button>
            <Link href="/arcade" className="link">Quit to the Arcade</Link>
          </div>
        )}
        {phase.at === "filing" && (
          <div className="grid h-full place-content-center gap-4 p-6 text-center" role="status">
            <p className="sheet px-8 py-6 font-type text-xl">{phase.error ?? "Filing your paperwork..."}</p>
            {phase.error && <button type="button" className="btn btn-yellow" onClick={() => file(phase.attemptId, phase.log)}>Submit again</button>}
          </div>
        )}
        {phase.at === "void" && (
          <div className="mx-auto grid h-full max-w-md place-content-center gap-5 p-6">
            <div className="sheet space-y-4 p-6">
              <span className="stamp text-red-deep">Void</span>
              <p>{VOID_COPY[phase.reason] ?? "That attempt could not be verified, so it was not scored."}</p>
              <p>The next assignment arrives in <Countdown to={resetAt} className="font-type" />.</p>
              <Link href={`/play/${gameId}`} className="btn btn-yellow w-full">Practice instead</Link>
            </div>
          </div>
        )}
        {phase.at === "result" && (
          <ResultSheet result={phase.result} gameId={gameId} daily={daily} signedIn={signedIn} date={date} resetAt={resetAt}
            onAgain={start} />
        )}
      </main>
    </div>
  );
}

function PlayArea({ seed, counting, paused, reducedMotion, createConfig, View, onReady, onComplete }: {
  seed: string; counting: boolean; paused: boolean; reducedMotion: boolean; createConfig: (s: string) => unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  View: React.ComponentType<any>; onReady: () => void; onComplete: (log: unknown) => void;
}) {
  const [config] = useState(() => createConfig(seed));
  const [n, setN] = useState(3);
  useEffect(() => {
    if (!counting) return;
    const id = setTimeout(() => (n > 1 ? setN(n - 1) : onReady()), 520);
    return () => clearTimeout(id);
  }, [counting, n, onReady]);
  if (counting) {
    return (
      <div className="grid h-full place-items-center" role="status" aria-label={`Starting in ${n}`}>
        <AnimatePresence mode="popLayout">
          <motion.span key={n} initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}
            className="font-display text-[min(50vw,16rem)] leading-none text-ink">{n}</motion.span>
        </AnimatePresence>
      </div>
    );
  }
  return <View config={config} paused={paused} reducedMotion={reducedMotion} onComplete={onComplete} />;
}

function Briefing({ gameId, daily, signedIn, date, busy, resuming, error, onStart }: {
  gameId: GameId; daily: boolean; signedIn: boolean; date: string; busy: boolean; resuming: boolean; error?: string; onStart: () => void;
}) {
  const g = gameById(gameId)!;
  return (
    <div className="mx-auto grid min-h-full max-w-4xl content-center gap-5 p-4 md:grid-cols-2 md:items-center md:gap-8 md:p-8">
      <GameCover id={gameId} className="mx-auto w-full max-w-40 border-2 border-ink md:max-w-none" />
      <div className="sheet p-5 md:p-7">
        <p className="form-label">{daily ? `Daily Assignment, ${shortDate(date)}` : "Practice"} / {g.durationLabel}</p>
        <h2 className="mt-1 text-4xl md:text-5xl">{g.name}</h2>
        <ol className="mt-4 space-y-2.5">
          {g.instructions.map((s, i) => (
            <li key={s} className="flex gap-3"><span className="font-display text-xl leading-snug">{i + 1}</span><span>{s}</span></li>
          ))}
        </ol>
        <p className="mt-3 text-muted">{g.controls}</p>
        <button type="button" onClick={onStart} disabled={busy} className="btn btn-yellow mt-5 w-full !min-h-14 !text-2xl">
          {busy ? "Opening file..." : resuming && daily ? "Restart attempt" : daily ? "Start assignment" : "Start practice"}
        </button>
        {error && <p role="alert" className="mt-4 font-semibold text-red-deep">{error}</p>}
        <p className="mt-4 text-base text-muted">
          {!daily ? "Practice is unlimited and never ranked. Every run is different."
            : resuming ? "Your first try was interrupted. You get one restart, then the file closes."
            : signedIn ? "One official attempt. No pausing."
            : "You're playing as a guest. One attempt; get hired afterwards to make it count."}
        </p>
      </div>
    </div>
  );
}

function ResultSheet({ result, gameId, daily, signedIn, date, resetAt, onAgain }: {
  result: Result; gameId: GameId; daily: boolean; signedIn: boolean; date: string; resetAt: number; onAgain: () => void;
}) {
  const g = gameById(gameId)!, gr = grade(result.normalized), r = result.rewards;
  const [shared, setShared] = useState("");
  const share = async () => {
    const out = await shareText(`${g.name}: ${result.normalized}/100. ${gr.label}.\nClocked Out, ${shortDate(date)}`, `${location.origin}/play/${daily ? "daily" : gameId}`);
    setShared(out === "copied" ? "Copied to clipboard" : out === "failed" ? "Sharing isn't available here" : "");
  };
  return (
    <div className="mx-auto max-w-lg p-4 pb-10 md:py-10">
      <section className="sheet overflow-hidden" aria-label="Result">
        <div className="relative px-5 pb-4 pt-5">
          <p className="form-label">Performance Review / {daily ? (result.ranked ? "Official" : "Unofficial") : "Practice"}</p>
          <div className="mt-1 flex items-end gap-2">
            <span className="font-display text-[7.5rem] leading-[0.95]" data-testid="final-score">{result.normalized}</span>
            <span className="pb-3 font-display text-3xl text-muted">/100</span>
          </div>
          <span className={`stamp stamp-in absolute right-4 top-14 max-w-44 text-center ${gr.tone}`}>{gr.label}</span>
          <p className="mt-2">{gr.line}</p>
          {result.newBest && <p className="mt-1 font-semibold text-green-deep">New practice best on this device.</p>}
        </div>
        <dl className="border-t-2 border-ink">
          {result.breakdown.map((b) => (
            <div key={b.label} className="flex justify-between gap-4 border-b border-ink/20 px-5 py-1.5 last:border-0">
              <dt>{b.label}</dt><dd className="font-type tabular-nums">{b.value}</dd>
            </div>
          ))}
        </dl>
        {r && (
          <div className="border-t-2 border-ink bg-yellow px-5 py-4" data-testid="rewards">
            <ul className="space-y-1">
              {r.pto.map((p) => <li key={p.label} className="flex justify-between"><span>{p.label}</span><span className="font-display text-lg">+{p.amount} PTO</span></li>)}
              <li className="flex justify-between"><span>Experience</span><span className="font-display text-lg">+{r.xp} XP</span></li>
            </ul>
            {(r.leveledUp || r.certifications.length > 0) && (
              <p className="mt-2 font-semibold">{r.leveledUp && `Promoted to level ${r.level}. `}{r.certifications.length > 0 && `Certified: ${r.certifications.join(", ")}.`}</p>
            )}
            <p className="mt-1">{r.streak}-day streak.</p>
          </div>
        )}
      </section>
      {daily && !signedIn && (
        <section className="mt-4 border-2 border-ink bg-ink p-5 text-paper on-dark">
          <h2 className="text-3xl">Make it official</h2>
          <p className="mt-2">Get hired today and this score goes on your record, with 25 PTO and a one-day streak.</p>
          <Link href="/hired" className="btn btn-yellow mt-4 w-full">Get hired</Link>
        </section>
      )}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {daily ? (
          <>
            <Link href="/desk" className={`btn ${signedIn ? "btn-yellow" : "btn-paper"}`}>Back to Desk</Link>
            <Link href={`/play/${gameId}`} className="btn btn-paper">Practice</Link>
          </>
        ) : (
          <>
            <button type="button" onClick={onAgain} className="btn btn-yellow">Go again</button>
            <Link href="/arcade" className="btn btn-paper">Back to Arcade</Link>
          </>
        )}
        <button type="button" onClick={share} className="btn btn-ink sm:col-span-2">Share result</button>
      </div>
      <p role="status" className="mt-2 min-h-6 text-center font-semibold">{shared}</p>
      {daily && <p className="text-center">Next assignment in <Countdown to={resetAt} className="font-type" />, at <LocalResetTime at={resetAt} />.</p>}
    </div>
  );
}
