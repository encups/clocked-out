import { z } from "zod";
import { createRng } from "../sdk/rng";
import { clampScore, type GameLogic } from "../sdk/types";
import { EMAILS, type Email, type Folder } from "./emails";

export interface InboxConfig { queue: Email[] }
export interface InboxLog { sorts: { f: Folder; t: number }[] }

export const DURATION_MS = 60_000;
/** Reading takes time; anything quicker than this on average isn't reading. */
const MIN_GAP_MS = 180;
const MIN_AVG_GAP_MS = 380;
const POINTS = { 1: 10, 2: 13, 3: 17 } as const;
export const PENALTY = 8;
/** Points for a 100: roughly 32 clean sorts in a minute. */
export const PAR = 400;

export const FOLDERS: { id: Folder; label: string; key: string; rule: string }[] = [
  { id: "junk", label: "Junk", key: "1", rule: "Sender isn't exactly @work.biz" },
  { id: "meetings", label: "Meetings", key: "2", rule: "Gives a time to show up" },
  { id: "hr", label: "HR", key: "3", rule: "From hr@work.biz" },
  { id: "action", label: "Action", key: "4", rule: "Everything else" },
];

/** +10% per five in a row, up to +50%. */
export const streakBonus = (streak: number) => 1 + Math.min(5, Math.floor(streak / 5)) * 0.1;

export function scoreSorts(queue: Email[], sorts: { f: Folder }[]) {
  let points = 0, streak = 0, best = 0, correct = 0;
  sorts.forEach((s, i) => {
    if (queue[i].folder === s.f) {
      points += Math.round(POINTS[queue[i].tier] * streakBonus(streak));
      streak++; correct++; best = Math.max(best, streak);
    } else { points = Math.max(0, points - PENALTY); streak = 0; }
  });
  return { points, streak, best, correct };
}

export const inboxZero: GameLogic<InboxConfig, InboxLog> = {
  id: "inbox-zero",
  name: "Inbox Zero",
  tagline: "Sixty seconds. Sixty emails. No reply-all.",
  description: "File every email in the right folder before the minute runs out. The senders get sneakier.",
  instructions: [
    "Check rules top to bottom. First match wins: Junk if the sender isn't exactly @work.biz, then Meetings if it gives a time, then HR if it's from hr@work.biz.",
    "Everything else goes to Action.",
    "Wrong folder costs 8 points and your streak. Streaks pay up to 50% extra.",
  ],
  controls: "Tap a folder, or press 1 to 4.",
  category: "sorting",
  skills: { knowledge: 0.75, reflexes: 0.25 },
  theme: { bg: "#4169E1", ink: "#FFFEFA", accent: "#FFCE32" },
  durationLabel: "60 sec",
  scoring: "Correct sorts earn 10, 13 or 17 points by difficulty, plus streak bonuses. 400 points or more is a 100.",
  modes: { practice: true, ranked: true },
  pause: "practice-only",
  maxDurationMs: DURATION_MS + 10_000,

  createConfig(seed) {
    const rng = createRng(`inbox-zero:${seed}`);
    const tier = (t: number) => rng.shuffle(EMAILS.filter((e) => e.tier === t));
    const [easy, mid, hard] = [tier(1), tier(2), tier(3)];
    // Opens easy, then mixes harder mail in earlier than anyone would like.
    return { queue: [
      ...easy.slice(0, 7), ...rng.shuffle([...easy.slice(7, 13), ...mid.slice(0, 8)]),
      ...rng.shuffle([...mid.slice(8), ...hard.slice(0, 10)]), ...rng.shuffle([...easy.slice(13), ...hard.slice(10)]),
    ] };
  },
  logSchema: z.object({
    sorts: z.array(z.object({ f: z.enum(["action", "meetings", "hr", "junk"]), t: z.number().int().min(0).max(DURATION_MS) })).max(EMAILS.length),
  }),
  // Clearing the whole inbox ends the round early.
  minElapsedMs: (c, log) => (log.sorts.length === c.queue.length ? log.sorts[log.sorts.length - 1].t : DURATION_MS),
  evaluate(config, log) {
    let last = 0;
    for (const s of log.sorts) {
      if (s.t < last) return { ok: false, reason: "out_of_order" };
      if (s.t - last < MIN_GAP_MS) return { ok: false, reason: "impossible_reaction" };
      last = s.t;
    }
    if (log.sorts.length > 5 && last / log.sorts.length < MIN_AVG_GAP_MS) return { ok: false, reason: "impossible_reaction" };
    const r = scoreSorts(config.queue, log.sorts);
    const total = log.sorts.length;
    return {
      ok: true, raw: r.points, normalized: clampScore((r.points / PAR) * 100),
      breakdown: [
        { label: "Points", value: String(r.points) },
        { label: "Filed correctly", value: `${r.correct} of ${total}` },
        { label: "Best streak", value: String(r.best) },
        { label: "Still unread", value: String(config.queue.length - total) },
      ],
      flags: total >= 45 && r.correct === total ? ["superhuman_reading"] : [],
    };
  },
};
