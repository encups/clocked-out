export const LOGO_COLORS = ["#FFCE32", "#F45050", "#26C281", "#4169E1", "#F6F4EE", "#171717"];
export const LOGO_MARKS = ["Tower", "Handshake", "Pie chart", "Globe", "Paperclip", "Growth"];

/** Original corporate marks, two-tone so they survive at 40px. */
export function CompanyLogo({ logo, className = "size-12" }: { logo: { mark: number; color: number }; className?: string }) {
  const bg = LOGO_COLORS[logo.color] ?? LOGO_COLORS[0];
  const ink = bg === "#171717" ? "#FFCE32" : "#171717";
  const p = { fill: "none", stroke: ink, strokeWidth: 5, strokeLinejoin: "miter" as const };
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="2" y="2" width="60" height="60" fill={bg} stroke="#171717" strokeWidth="4" />
      {[
        <path key="0" d="M12 52V28H26V52M26 52V12H40V52M40 52V22H52V52" {...p} />,
        <path key="1" d="M8 24L22 18L32 26L42 18L56 24M14 38L28 50L34 44L40 48L50 38M32 26L24 34L30 38L38 32L50 42" {...p} />,
        <g key="2"><circle cx="32" cy="32" r="20" {...p} /><path d="M32 32V12A20 20 0 0 1 52 32Z" fill={ink} /></g>,
        <g key="3"><circle cx="32" cy="32" r="20" {...p} /><path d="M12 32H52M32 12Q18 32 32 52M32 12Q46 32 32 52" {...p} strokeWidth="4" /></g>,
        <path key="4" d="M24 20V42A8 8 0 0 0 40 42V18A5 5 0 0 0 30 18V40A2 2 0 0 0 34 40V22" {...p} />,
        <path key="5" d="M10 50L24 36L34 42L52 16M38 16H52V30" {...p} />,
      ][logo.mark] ?? null}
    </svg>
  );
}
