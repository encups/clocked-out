import type { ReactNode } from "react";
import type { GameId } from "@/games/sdk/types";

const INK = "#171717", S = { stroke: INK, strokeWidth: 6, strokeLinejoin: "round" as const };
const title = (t: string, x: number, y: number, size: number, fill = INK, anchor: "start" | "middle" | "end" = "start") => (
  <text x={x} y={y} fontFamily="Anton, Impact, sans-serif" fontSize={size} fill={fill} textAnchor={anchor}>{t}</text>
);

/** Illustrated covers, 300×360, one drawing style per game. */
const COVERS: Record<GameId, ReactNode> = {
  "punch-in": (
    <>
      <rect width="300" height="360" fill="#FFCE32" />
      <path d="M0 250H300V360H0Z" fill={INK} />
      <rect x="44" y="92" width="212" height="190" fill="#3A3935" {...S} />
      <circle cx="150" cy="176" r="70" fill="#F6F4EE" {...S} />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M150 ${i % 3 ? 114 : 112}V${i % 3 ? 120 : 126}`} stroke={INK} strokeWidth={i % 3 ? 4 : 7} transform={`rotate(${i * 30} 150 176)`} />)}
      <path d="M150 176V130M150 176L178 212" fill="none" stroke={INK} strokeWidth="9" />
      <path d="M150 190L104 146" stroke="#F45050" strokeWidth="5" /><circle cx="150" cy="176" r="8" fill="#F45050" />
      <path d="M100 260H200V340H100Z" fill="#F6F4EE" {...S} />
      <path d="M112 284H188M112 302H188M112 320H188" stroke={INK} strokeWidth="3" />
      <path d="M150 276V328" stroke={INK} strokeWidth="3" />
      <rect x="156" y="288" width="26" height="10" fill="#F45050" />
      {title("PUNCH IN", 150, 72, 62, INK, "middle")}
    </>
  ),
  "inbox-zero": (
    <>
      <rect width="300" height="360" fill="#4169E1" />
      {[[36, 216, -9], [150, 226, 7], [82, 166, 4], [30, 132, -5], [142, 136, 10]].map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x + 60} ${y + 40})`}>
          <rect x={x} y={y} width="122" height="82" fill={["#F6F4EE", "#FFCE32", "#F6F4EE", "#F45050", "#F6F4EE"][i]} {...S} />
          <path d={`M${x} ${y}l61 46 61-46`} fill="none" {...S} />
        </g>
      ))}
      <path d="M0 296H300V360H0Z" fill={INK} />
      <path d="M22 296L42 262H258L278 296Z" fill="#26C281" {...S} />
      {title("INBOX", 20, 72, 62, "#F6F4EE")}
      {title("ZERO", 280, 72, 62, "#FFCE32", "end")}
      <circle cx="248" cy="138" r="26" fill="#F45050" {...S} />{title("99", 248, 149, 28, INK, "middle")}
    </>
  ),
  "mandatory-training": (
    <>
      <rect width="300" height="360" fill="#26C281" />
      <path d="M22 96H278V276H22Z" fill="#F6F4EE" {...S} /><path d="M12 84H288V102H12Z" fill={INK} />
      <path d="M150 276V322M96 346L150 314L204 346" fill="none" {...S} />
      <g transform="translate(74 152)"><path d="M-18 -18H14V20H-18ZM14 -8H26V10H14" fill="#4169E1" {...S} /></g>
      <g transform="translate(150 152)"><circle r="24" fill="#FFCE32" {...S} /><path d="M0 -14V2L10 9" fill="none" {...S} /></g>
      <g transform="translate(226 152)"><path d="M-20 -22H20V24H-20Z" fill="#F45050" {...S} /><path d="M-10 -8H10M-10 4H10" {...S} strokeWidth={5} /></g>
      <g transform="translate(112 228)"><path d="M-24 14H26V4L6 4L-20 -12Z" fill="#F45050" {...S} /></g>
      <g transform="translate(188 228)"><path d="M-22 18H22L14 -14H-14Z" fill="#26C281" {...S} /><path d="M-8 -14V-24H8V-14" fill="none" {...S} /></g>
      <path d="M94 152H122M178 152H200M214 182L200 208M160 228H142" fill="none" stroke={INK} strokeWidth="5" strokeDasharray="6 6" />
      {title("MANDATORY", 150, 42, 41, INK, "middle")}{title("TRAINING", 150, 78, 34, "#F6F4EE", "middle")}
    </>
  ),
  "paper-trail": (
    <>
      <rect width="300" height="360" fill="#E3C88F" />
      <path d="M0 78H110L128 58H300" fill="none" stroke="#B9975A" strokeWidth="5" />
      <path d={Array.from({ length: 6 }, (_, i) => `M${35 + i * 46} 104V334M35 ${104 + i * 46}H265`).join("")} stroke="#B9975A" strokeWidth="3" />
      <g fill="none" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round">
        <path d="M58 127V219H104V311" stroke="#F45050" /><path d="M104 127H242V173H150V219" stroke="#4169E1" />
        <path d="M150 311V265H196V219H242V311" stroke="#0C8A55" />
      </g>
      {([[58, 127, "#F45050"], [104, 311, "#F45050"], [104, 127, "#4169E1"], [150, 219, "#4169E1"], [150, 311, "#0C8A55"], [242, 311, "#0C8A55"]] as const).map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}><path d="M-15 -19H7L15 -11V19H-15Z" fill="#FFFEFA" {...S} strokeWidth={5} /><path d="M-7 -4H7M-7 6H7" stroke={c} strokeWidth="5" /></g>
      ))}
      {title("PAPER TRAIL", 150, 48, 50, INK, "middle")}
    </>
  ),
  trashketball: (
    <>
      <rect width="300" height="360" fill="#F45050" />
      <path d="M0 296H300V360H0Z" fill="#8C2A24" /><path d="M0 296H300" stroke={INK} strokeWidth="6" />
      <path d="M176 214H276L262 322H190Z" fill="#F6F4EE" {...S} />
      <path d="M190 236L200 312M210 236L214 312M242 236L238 312M262 236L252 312M184 256H268M188 284H264" stroke={INK} strokeWidth="4" />
      <ellipse cx="226" cy="214" rx="54" ry="11" fill={INK} />
      <path d="M36 292Q70 70 222 172" fill="none" stroke="#F6F4EE" strokeWidth="6" strokeDasharray="4 15" strokeLinecap="round" />
      <path d="M96 116L120 98L148 104L160 128L150 156L122 164L98 148Z" fill="#FFFEFA" {...S} />
      <path d="M120 98L126 122L98 148M126 122L160 128M126 122L122 164" fill="none" stroke={INK} strokeWidth="4" />
      {title("TRASHKETBALL", 150, 58, 51, "#FFCE32", "middle")}
    </>
  ),
};

/** `art` leaves out the lettering, for places that print the name themselves. */
export function GameCover({ id, className, art }: { id: GameId; className?: string; art?: boolean }) {
  return <svg viewBox={art ? "0 86 300 274" : "0 0 300 360"} className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">{COVERS[id]}</svg>;
}
