import type { GameId, Skill } from "@/games/sdk/types";

export const REWARDS = { daily: 25, matchupWin: 100, levelUp: 100, streak7: 150 } as const;
export const XP = { dailyBase: 50, matchupWin: 100 } as const;

/** XP needed to *reach* a level: 0, 100, 300, 600, 1000… */
export const xpForLevel = (level: number) => 50 * level * (level - 1);
export function levelForXp(xp: number): number {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}
export function levelProgress(xp: number) {
  const level = levelForXp(xp);
  const from = xpForLevel(level), to = xpForLevel(level + 1);
  return { level, into: xp - from, needed: to - from, pct: (xp - from) / (to - from) };
}

export const SKILLS: Skill[] = ["reflexes", "memory", "precision", "strategy", "knowledge"];
export const SKILL_ABBR: Record<Skill, string> = {
  reflexes: "REF", memory: "MEM", precision: "PRE", strategy: "STR", knowledge: "KNO",
};
export const SKILL_MIN_SAMPLES = 3;
export const OVERALL_MIN_SAMPLES = 5;

export interface Rating { value: number | null; provisional: boolean }
export interface Ratings { overall: Rating; skills: Record<Skill, Rating>; samples: number }

/**
 * Ratings run 40–99 and come only from ranked scores. Small samples are pulled
 * toward 60 so one lucky morning can't mint a 99; with no data there's no number.
 */
export function computeRatings(
  scores: { gameId: GameId; normalized: number }[], // newest first
  weightsFor: (id: GameId) => Partial<Record<Skill, number>>,
): Ratings {
  const skills = {} as Record<Skill, Rating>;
  for (const skill of SKILLS) {
    const relevant = scores.filter((s) => (weightsFor(s.gameId)[skill] ?? 0) > 0).slice(0, 12);
    if (!relevant.length) { skills[skill] = { value: null, provisional: true }; continue; }
    let sum = 60 * 1.5, weight = 1.5;
    for (const s of relevant) {
      const w = weightsFor(s.gameId)[skill]!;
      sum += (40 + s.normalized * 0.59) * w;
      weight += w;
    }
    skills[skill] = { value: Math.min(99, Math.round(sum / weight)), provisional: relevant.length < SKILL_MIN_SAMPLES };
  }
  const known = SKILLS.map((s) => skills[s].value).filter((v): v is number => v !== null);
  return {
    skills,
    samples: scores.length,
    overall: {
      value: known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null,
      provisional: scores.length < OVERALL_MIN_SAMPLES || known.length < SKILLS.length,
    },
  };
}

/** Next streak state after completing `today`. Same-day repeats change nothing. */
export function nextStreak(current: number, lastDate: string | null, today: string, dayBefore: string) {
  if (lastDate === today) return current;
  return lastDate === dayBefore ? current + 1 : 1;
}
/** What to display: a streak that wasn't extended yesterday or today is over. */
export const liveStreak = (current: number, lastDate: string | null, today: string, yesterday: string) =>
  lastDate === today || lastDate === yesterday ? current : 0;
