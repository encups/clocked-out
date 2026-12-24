import { shortDate, weekday } from "@/lib/dates";
import type { LiveMatch, LiveSide } from "@/server/domain/companies";

export function MatchCard({ match, me }: { match: LiveMatch; me?: string }) {
  const { home, away } = match;
  if (!away) return <div className="sheet p-4"><p><b className="font-semibold">{home.name}{home.id === me && " (you)"}</b> has a bye this week. It won&apos;t count for or against anyone.</p></div>;
  const [l, r] = away.id === me ? [away, home] : [home, away];
  return (
    <div className="sheet overflow-hidden" data-testid="match-card">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 p-4 pb-2">
        <Side s={l} me={me} lead={l.total > r.total} /><span className="pb-2 font-display text-xl text-muted">VS</span><Side s={r} me={me} lead={r.total > l.total} right />
      </div>
      <table className="w-full table-fixed text-center">
        <caption className="sr-only">Daily scores. Bold scores count toward the total.</caption>
        <thead><tr className="border-t-2 border-ink">{l.days.map((d) => <th key={d.date} scope="col" className="font-cond text-sm font-semibold">{weekday(d.date)}</th>)}</tr></thead>
        <tbody>{[l, r].map((s) => <tr key={s.id} className="border-t border-ink/25">{s.days.map((d) => <td key={d.date} className={`py-1 font-display text-lg ${d.counts ? "" : "text-muted/80"} ${d.score !== null && !d.counts ? "line-through" : ""}`}>{d.score ?? "--"}</td>)}</tr>)}</tbody>
      </table>
      <p className="border-t-2 border-ink bg-manila px-4 py-1.5 text-base">Week {match.week}, through {shortDate(match.endsOn)}. Best five of seven count.</p>
    </div>
  );
}
const Side = ({ s, me, lead, right }: { s: LiveSide; me?: string; lead: boolean; right?: boolean }) => (
  <div className={`min-w-0 ${right ? "text-right" : ""}`}><p className="truncate font-semibold">{s.name}{s.id === me && " (you)"}</p>
    <p className={`inline-block font-display text-6xl leading-none ${lead ? "bg-yellow px-1.5" : ""}`}>{s.total}</p></div>
);
