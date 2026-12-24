/** League maths. Pure, so standings can be tested without a database. */
export interface Pairing { week: number; home: string; away: string | null }

/**
 * Circle-method round robin. Everyone meets everyone once per cycle; with an odd
 * roster each player sits out exactly one week per cycle. Home and away swap
 * between cycles.
 */
export function roundRobin(players: string[], cycles = 1): Pairing[] {
  if (players.length < 2) return [];
  const slots: (string | null)[] = [...players];
  if (slots.length % 2) slots.push(null);
  const n = slots.length, out: Pairing[] = [];
  for (let c = 0; c < cycles; c++) {
    let ring = [...slots];
    for (let r = 0; r < n - 1; r++) {
      for (let i = 0; i < n / 2; i++) {
        const [a, b] = [ring[i], ring[n - 1 - i]];
        const week = c * (n - 1) + r + 1;
        if (a === null || b === null) out.push({ week, home: (a ?? b)!, away: null });
        else out.push((r + c) % 2 ? { week, home: b, away: a } : { week, home: a, away: b });
      }
      ring = [ring[0], ring[n - 1], ...ring.slice(1, n - 1)];
    }
  }
  return out;
}
export const weeksInCycle = (members: number) => (members % 2 ? members : members - 1);

export type TieRule = "tie" | "best_single" | "sixth_score";
export const TIE_RULES: Record<TieRule, string> = {
  tie: "It stays a tie",
  best_single: "Highest single score wins",
  sixth_score: "Sixth-best score wins",
};
const sorted = (s: number[]) => [...s].sort((a, b) => b - a);
export const weekTotal = (scores: number[]) => sorted(scores).slice(0, 5).reduce((a, b) => a + b, 0);

export type MatchResult = "home" | "away" | "tie" | "no_contest";
export function decide(home: number[], away: number[], rule: TieRule): MatchResult {
  if (!home.length && !away.length) return "no_contest";
  const diff = weekTotal(home) - weekTotal(away);
  if (diff) return diff > 0 ? "home" : "away";
  // Turning up beats not turning up, even with a week of zeroes.
  if (!home.length || !away.length) return home.length ? "home" : "away";
  if (rule === "tie") return "tie";
  const at = rule === "best_single" ? 0 : 5;
  const extra = (sorted(home)[at] ?? 0) - (sorted(away)[at] ?? 0);
  return extra ? (extra > 0 ? "home" : "away") : "tie";
}

export interface Standing { id: string; wins: number; losses: number; ties: number; played: number; points: number; pct: number; avg: number }
interface Match { home_id: string; away_id: string | null; home_score: number | null; away_score: number | null; result: MatchResult | "bye" | null }
/**
 * Win percentage first (ties are half a win), then average weekly points.
 * Averages, not totals, because a bye week must neither help nor hurt.
 */
export function standings(members: string[], matches: Match[]): Standing[] {
  const table = new Map(members.map((id) => [id, { id, wins: 0, losses: 0, ties: 0, played: 0, points: 0, pct: 0, avg: 0 }]));
  for (const m of matches) {
    if (!m.result || m.result === "bye" || m.result === "no_contest") continue;
    const sides = [[m.home_id, m.home_score, "home"], [m.away_id, m.away_score, "away"]] as const;
    for (const [id, score, side] of sides) {
      const row = id && table.get(id);
      if (!row) continue;
      row.played++; row.points += score ?? 0;
      if (m.result === "tie") row.ties++; else if (m.result === side) row.wins++; else row.losses++;
    }
  }
  for (const r of table.values()) if (r.played) { r.pct = (r.wins + r.ties / 2) / r.played; r.avg = r.points / r.played; }
  return [...table.values()].sort((a, b) => b.pct - a.pct || b.avg - a.avg || b.wins - a.wins);
}
