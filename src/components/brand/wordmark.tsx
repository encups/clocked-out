/**
 * The Clocked Out wordmark: block capitals drawn on a 100-unit grid. The O in
 * CLOCKED is a clock stopped at five.
 */
const LETTERS: Record<string, { d: string; w: number }> = {
  C: { d: "M40 27V16L33 9H16L9 16V84L16 91H33L40 84V73", w: 49 },
  L: { d: "M9 0V91H43", w: 43 },
  O: { d: "M16 9H33L40 16V84L33 91H16L9 84V16Z", w: 49 },
  K: { d: "M9 0V100M42 0L16 50L42 100", w: 49 },
  E: { d: "M43 9H9V91H43M9 50H37", w: 43 },
  D: { d: "M9 9H31L40 18V82L31 91H9Z", w: 49 },
  U: { d: "M9 0V84L16 91H33L40 84V0", w: 49 },
  T: { d: "M0 9H46M23 9V100", w: 46 },
  clock: { d: "M19 9H47L57 19V81L47 91H19L9 81V19Z", w: 66 },
};
const GAP = 7, SPACE = 24;

function layout(words: string[]) {
  let x = 0;
  const out: { ch: string; x: number }[] = [];
  words.forEach((w, wi) => {
    if (wi) x += SPACE - GAP;
    [...w].forEach((ch, i) => {
      const glyph = wi === 0 && ch === "O" && i === 2 ? "clock" : ch;
      out.push({ ch: glyph, x });
      x += LETTERS[glyph].w + GAP;
    });
  });
  return { letters: out, width: x - GAP };
}

export function Wordmark({ stacked = false, className, accent = "#F45050", title = "Clocked Out" }: {
  stacked?: boolean; className?: string; accent?: string; title?: string;
}) {
  const lines = stacked ? [layout(["CLOCKED"]), layout(["OUT"])] : [layout(["CLOCKED", "OUT"])];
  const width = Math.max(...lines.map((l) => l.width));
  return (
    <svg viewBox={`0 0 ${width} ${stacked ? 100 + 12 + 100 * (width / lines[1].width) : 100}`} className={className} role="img" aria-label={title}>
      {lines.map((l, i) => (
        <g key={i} transform={i ? `translate(0 112) scale(${width / l.width})` : undefined}
          fill="none" stroke="currentColor" strokeWidth={18} strokeMiterlimit={10}>
          {l.letters.map(({ ch, x }, j) => (
            <g key={j} transform={`translate(${x} 0)`}>
              <path d={LETTERS[ch].d} />
              {ch === "clock" && <path d="M33 25V52L43 69" stroke={accent} strokeWidth={8} />}
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** The icon: a wall time clock with a card in the slot. */
export function ClockIcon({ className, body = "#FFCE32", ink = "#171717" }: { className?: string; body?: string; ink?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M22 2h20v16H22z" fill="#F6F4EE" stroke={ink} strokeWidth="4" />
      <path d="M6 12h52v50H6z" fill={body} stroke={ink} strokeWidth="4" />
      <circle cx="32" cy="38" r="16" fill="#F6F4EE" stroke={ink} strokeWidth="4" />
      <path d="M32 27v11l5.5 9" fill="none" stroke="#F45050" strokeWidth="4" />
    </svg>
  );
}
