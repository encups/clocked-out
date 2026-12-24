"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { GameViewProps } from "../sdk/types";
import { useTimed } from "../sdk/use-timed";
import type { Folder } from "./emails";
import { DURATION_MS, FOLDERS, scoreSorts, type InboxConfig, type InboxLog } from "./logic";

const TONE: Record<Folder, string> = { junk: "bg-red", meetings: "bg-yellow", hr: "bg-green", action: "bg-sheet" };

export function InboxZeroView({ config, paused, reducedMotion, onComplete }: GameViewProps<InboxConfig, InboxLog>) {
  const [sorts, setSorts] = useState<InboxLog["sorts"]>([]);
  const [last, setLast] = useState<{ ok: boolean; answer: Folder; picked: Folder } | null>(null);
  const done = useRef(false);
  const filed = useRef<InboxLog["sorts"]>([]); // always current, even between renders
  const finish = (final: InboxLog["sorts"]) => { if (!done.current) { done.current = true; onComplete({ sorts: final }); } };
  const { now, elapsed } = useTimed(DURATION_MS, paused, () => finish(filed.current));

  const sort = (f: Folder) => {
    const prev = filed.current, mail = config.queue[prev.length], t = elapsed();
    if (paused || done.current || !mail || t >= DURATION_MS) return;
    if (t - (prev.at(-1)?.t ?? 0) < 200) return; // swallow double taps
    const next = [...prev, { f, t }];
    filed.current = next;
    setSorts(next);
    setLast({ ok: mail.folder === f, answer: mail.folder, picked: f });
    if (next.length === config.queue.length) finish(next);
  };
  const latest = useRef(sort);
  useEffect(() => { latest.current = sort; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const hit = FOLDERS.find((f) => f.key === e.key);
      if (hit && !e.repeat) { e.preventDefault(); latest.current(hit.id); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const mail = config.queue[sorts.length], score = scoreSorts(config.queue, sorts);
  const left = Math.ceil((DURATION_MS - now) / 1000);
  const [user, domain] = mail ? mail.from.split("@") : ["", ""];
  return (
    <div className="mx-auto flex h-full max-w-2xl select-none flex-col p-3 md:justify-center md:p-6" data-testid="inbox-surface">
      <div className="flex min-h-0 flex-col border-[3px] border-ink bg-manila max-md:flex-1">
        <div className="flex items-center justify-between bg-ink px-3 py-1.5 text-paper">
          <span><span className="font-display text-2xl text-yellow" data-testid="points">{score.points}</span> <span className="font-cond font-semibold">pts</span></span>
          <span className="font-cond font-semibold">{score.streak >= 5 ? `Streak ${score.streak}` : `${config.queue.length - sorts.length} unread`}</span>
          <span className={`font-display text-2xl tabular-nums ${left <= 10 ? "text-red" : ""}`} role="timer" aria-label={`${left} seconds left`}>{left}</span>
        </div>
        <div className="relative min-h-40 flex-1 overflow-hidden p-3 md:min-h-64 md:p-6">
          {[2, 1].map((n) => sorts.length + n < config.queue.length && (
            <div key={n} className="absolute inset-x-3 top-3 h-40 border-2 border-ink bg-sheet md:inset-x-6 md:top-6" style={{ transform: `translate(${n * 5}px, ${n * 6}px)` }} />
          ))}
          <AnimatePresence initial={false} mode="popLayout">
            {mail && (
              <motion.article key={mail.id} className="relative h-40 border-2 border-ink bg-sheet p-4 md:p-5"
                initial={reducedMotion ? false : { y: 10, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { y: 220, scale: 0.4, opacity: 0 }} transition={{ duration: 0.13 }}>
                <p className="truncate font-type text-[1.05rem] md:text-xl">{user}<b className="bg-yellow/60">@{domain}</b></p>
                <h2 className="mt-3 font-body text-2xl font-bold normal-case leading-tight md:text-3xl" data-testid="subject" data-mail={mail.id}>{mail.subject}</h2>
              </motion.article>
            )}
          </AnimatePresence>
        </div>
        <p className="min-h-8 px-3 pb-2 text-center font-semibold md:px-6" aria-live="polite">
          {last && (last.ok ? <span className="text-green-deep">Filed.</span>
            : <span className="text-red-deep">Not {name(last.picked)}. That was {name(last.answer)}.</span>)}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4 pb-2">
        {FOLDERS.map((f) => (
          <button key={f.id} type="button" data-folder={f.id}
            onPointerDown={(e) => { e.preventDefault(); sort(f.id); }}
            onClick={(e) => { if (e.detail === 0) sort(f.id); }}
            className={`btn ${TONE[f.id]} !h-auto !min-h-[5.25rem] flex-col !gap-1 !px-2 text-ink`}>
            <span className="text-2xl">{f.label}</span>
            <span className="font-body text-sm font-medium normal-case leading-tight">{f.rule}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
const name = (f: Folder) => FOLDERS.find((x) => x.id === f)!.label;
