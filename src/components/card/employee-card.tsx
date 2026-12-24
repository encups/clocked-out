import { useId, type ReactNode } from "react";
import type { AvatarConfig } from "@/lib/avatar";
import { CARD_COLORS, TITLE_TEXT, type Equipped } from "@/lib/cosmetics";
import { SKILLS, SKILL_ABBR, type Ratings } from "@/lib/progression";
import { AvatarArt } from "./avatar";

export interface CardData {
  username: string; employeeNumber: number | null; jobTitle: string; avatar: AvatarConfig;
  level: number; ratings: Ratings | null; wins: number; losses: number; championships: number; streak: number;
  equipped: Equipped;
}
const INK = "#171717", PAPER = "#FFFEFA";
const cond = "'Barlow Condensed', 'Arial Narrow', sans-serif";
const display = "Anton, Impact, sans-serif";

/**
 * The collectible badge, 320×480. Pure SVG with no external references, so the
 * same markup is used on screen, in the store preview and for PNG export.
 */
export function EmployeeCard({ data, className, svgId }: { data: CardData; className?: string; svgId?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { equipped: eq, ratings } = data;
  const color = CARD_COLORS[eq.color ?? "default"] ?? CARD_COLORS.default;
  const title = (eq.title && TITLE_TEXT[eq.title]) || data.jobTitle;
  const ovr = ratings?.overall;
  const nameSize = Math.min(42, 520 / Math.max(6, data.username.length));
  return (
    <svg id={svgId} viewBox="0 0 320 480" className={className} role="img" xmlns="http://www.w3.org/2000/svg"
      aria-label={`Employee badge: ${data.username}, ${title}. Overall ${ovr?.value ?? "not yet rated"}${ovr?.value && ovr.provisional ? " provisional" : ""}. Level ${data.level}.`}>
      <defs>
        <clipPath id={`${uid}c`}><rect x="4" y="4" width="312" height="472" rx="16" /></clipPath>
        <clipPath id={`${uid}p`}><rect x="18" y="54" width="284" height="252" /></clipPath>
        <pattern id={`${uid}h`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.500" fill={INK} /></pattern>
        <linearGradient id={`${uid}f`} x1="0" y1="0" x2="1" y2="1">
          {["#F45050", "#FFCE32", "#26C281", "#4169E1", "#F45050"].map((c, i) => <stop key={i} offset={i / 4} stopColor={c} />)}
        </linearGradient>
        <linearGradient id={`${uid}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F2F2F0" /><stop offset=".48" stopColor="#8E8E8A" /><stop offset=".52" stopColor="#5C5C58" /><stop offset="1" stopColor="#D5D5D0" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${uid}c)`}>
        <rect width="320" height="480" fill={color.fill} />
        <g clipPath={`url(#${uid}p)`}>
          <Background id={eq.background} accent={color.fill} />
          <g transform="translate(38 72) scale(1.19)"><AvatarArt a={data.avatar} /></g>
          <Texture id={eq.texture} uid={uid} />
        </g>
        <rect x="18" y="54" width="284" height="252" fill="none" stroke={INK} strokeWidth="4" />
        {/* Lanyard slot and header */}
        <rect x="132" y="14" width="56" height="12" rx="6" fill="#F6F4EE" stroke={INK} strokeWidth="3" />
        <text x="20" y="44" fontFamily={cond} fontWeight="700" fontSize="16" fill={color.on}>CLOCKED OUT</text>
        <text x="300" y="44" textAnchor="end" fontFamily={cond} fontWeight="700" fontSize="16" fill={color.on}>
          {data.employeeNumber ? `NO. ${data.employeeNumber}` : "VISITOR"}
        </text>
        {/* Overall */}
        <path d="M18 54H98V146L58 164L18 146Z" fill={INK} />
        <text x="58" y="116" textAnchor="middle" fontFamily={display} fontSize="52" fill={color.fill === "#4169E1" ? PAPER : color.fill}>{ovr?.value ?? "--"}</text>
        <text x="58" y="137" textAnchor="middle" fontFamily={cond} fontWeight="700" fontSize="14" fill={PAPER}>
          {ovr?.value == null ? "UNRATED" : ovr.provisional ? "PROVISIONAL" : "OVERALL"}
        </text>
        <Badge id={eq.badge} />
        <Nameplate id={eq.nameplate}>
          {(fill) => <text x="160" y={326 + nameSize * 0.43} textAnchor="middle" fontFamily={display} fontSize={nameSize} fill={fill}>{data.username.toUpperCase()}</text>}
        </Nameplate>
        <text x="160" y="374" textAnchor="middle" fontFamily={cond} fontWeight="700" fontSize="19" fill={color.on}>{title.toUpperCase()}</text>
        {/* Skills */}
        <rect x="18" y="386" width="284" height="50" fill={PAPER} stroke={INK} strokeWidth="3" />
        {SKILLS.map((s, i) => {
          const r = ratings?.skills[s], cx = 18 + 56.8 * (i + 0.5);
          return (
            <g key={s}>
              {i > 0 && <path d={`M${18 + 56.8 * i} 386V436`} stroke={INK} strokeWidth="2" />}
              <text x={cx} y="414" textAnchor="middle" fontFamily={display} fontSize="24" fill={r?.value ? INK : "#827d70"}>{r?.value ?? "--"}</text>
              <text x={cx} y="430" textAnchor="middle" fontFamily={cond} fontWeight="700" fontSize="13" fill={INK}>{SKILL_ABBR[s]}</text>
            </g>
          );
        })}
        <text x="20" y="459" fontFamily={cond} fontWeight="700" fontSize="16" fill={color.on}>LEVEL {data.level}</text>
        <text x="160" y="459" textAnchor="middle" fontFamily={cond} fontWeight="700" fontSize="16" fill={color.on}>{data.wins}W {data.losses}L</text>
        <text x="300" y="459" textAnchor="end" fontFamily={cond} fontWeight="700" fontSize="16" fill={color.on}>
          {data.championships > 0 ? `${data.championships}X CHAMPION` : `${data.streak}-DAY STREAK`}
        </text>
      </g>
      <Border id={eq.border} uid={uid} />
    </svg>
  );
}

function Background({ id, accent }: { id?: string; accent: string }) {
  switch (id) {
    case "bg-carpet": return <g><rect x="18" y="54" width="284" height="252" fill="#4A3F5C" />{grid(8, 9, (x, y, k) => <path key={k} d={`M${x} ${y}l10 6-4 11-11-3z`} fill={["#F45050", "#26C281", "#FFCE32"][k % 3]} opacity=".75" transform={`rotate(${(k * 47) % 180} ${x} ${y})`} />)}</g>;
    case "bg-cubicle": return <g><rect x="18" y="54" width="284" height="252" fill="#9AA7A0" />{grid(18, 16, (x, y, k) => <path key={k} d={k % 2 ? `M${x} ${y}h12` : `M${x + 6} ${y - 6}v12`} stroke="#6E7D75" strokeWidth="4" />)}<path d="M18 86H302" stroke={INK} strokeWidth="6" /></g>;
    case "bg-blueprint": return <g><rect x="18" y="54" width="284" height="252" fill="#23479E" />{lines(20, "#5C80D6", 1)}<path d="M160 70v24M70 94h180M70 94v22M160 94v22M250 94v22M44 116h52v26H44zM134 116h52v26h-52zM224 116h52v26h-52z" stroke="#E6EDFF" strokeWidth="3" fill="none" /></g>;
    case "bg-sunset": return <g><rect x="18" y="54" width="284" height="252" fill="#F45050" /><rect x="18" y="170" width="284" height="136" fill="#FFCE32" /><circle cx="160" cy="178" r="84" fill="#FFF0B8" />{[196, 212, 232, 256, 284].map((y, i) => <rect key={y} x="18" y={y} width="284" height={5 + i * 2} fill="#F45050" />)}</g>;
    case "bg-midnight": return <g><rect x="18" y="54" width="284" height="252" fill="#10172E" />{grid(9, 8, (x, y, k) => <rect key={k} x={x} y={y} width="17" height="20" fill={(k * 7) % 5 === 0 ? "#FFCE32" : "#1F2A4D"} />)}</g>;
    case "bg-gold": return <g><rect x="18" y="54" width="284" height="252" fill="#C9941A" />{Array.from({ length: 18 }, (_, i) => <path key={i} d="M160 180L150 -140H170Z" fill="#FFE48C" transform={`rotate(${i * 20} 160 180)`} />)}</g>;
    default: return <g><rect x="18" y="54" width="284" height="252" fill="#F6F4EE" />{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${-60 + i * 74} 306L${70 + i * 74} 54h26L${-34 + i * 74} 306z`} fill={accent} opacity=".55" />)}</g>;
  }
}
const grid = (cols: number, rows: number, f: (x: number, y: number, k: number) => ReactNode) =>
  Array.from({ length: cols * rows }, (_, k) => f(28 + (k % cols) * (272 / cols), 66 + Math.floor(k / cols) * (244 / rows), k));
const lines = (step: number, stroke: string, w: number) => (
  <path d={Array.from({ length: 15 }, (_, i) => `M${18 + i * step} 54V306M18 ${54 + i * step}H302`).join("")} stroke={stroke} strokeWidth={w} />
);

function Texture({ id, uid }: { id?: string; uid: string }) {
  switch (id) {
    case "texture-halftone": return <rect x="18" y="54" width="284" height="252" fill={`url(#${uid}h)`} opacity=".3" />;
    case "texture-coffee": return <g fill="none" stroke="#7A4B22" opacity=".55"><circle cx="246" cy="250" r="42" strokeWidth="7" /><circle cx="249" cy="252" r="36" strokeWidth="2" /><path d="M200 300q10 -6 14 6" strokeWidth="5" /></g>;
    case "texture-confidential": return <g transform="rotate(-24 160 200)"><rect x="42" y="214" width="236" height="50" fill="none" stroke="#B3261E" strokeWidth="6" /><text x="160" y="254" textAnchor="middle" fontFamily={display} fontSize="40" fill="#B3261E">CONFIDENTIAL</text></g>;
    case "texture-foil": return <g opacity=".42" style={{ mixBlendMode: "color" }}><rect x="18" y="54" width="284" height="252" fill={`url(#${uid}f)`} /></g>;
    default: return null;
  }
}

function Nameplate({ id, children }: { id?: string; children: (fill: string) => ReactNode }) {
  const box = { x: 10, y: 298, width: 300, height: 56 };
  switch (id) {
    case "plate-label": return <g><rect {...box} rx="6" fill="#B3261E" /><rect x="14" y="302" width="292" height="48" rx="4" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2" />{children("#FFFEFA")}</g>;
    case "plate-brass": return <g><rect {...box} fill="#D9AE4A" stroke={INK} strokeWidth="4" /><path d="M12 300h296v8H12z" fill="#F7E2A6" />{[20, 300].map((x) => <circle key={x} cx={x} cy="326" r="4" fill="#7A5B14" />)}{children(INK)}</g>;
    case "plate-redacted": return <g><rect {...box} fill="#FFFEFA" stroke={INK} strokeWidth="4" /><path d="M18 304H120V311H18ZM196 341H302V348H196Z" fill={INK} />{children(INK)}</g>;
    case "plate-led": return <g><rect {...box} fill="#0B0B0B" stroke="#55534d" strokeWidth="4" />{children("#FFB000")}<path d={Array.from({ length: 14 }, (_, i) => `M12 ${300 + i * 4}H308`).join("")} stroke="#0B0B0B" strokeWidth="1" /></g>;
    default: return <g><rect {...box} fill={INK} />{children("#FFFEFA")}</g>;
  }
}

function Badge({ id }: { id?: string }) {
  const art: Record<string, ReactNode> = {
    "badge-mug": <path d="M-13 -12H9V14H-13ZM9 -6H17V7H9M-6 -5H2" fill={PAPER} />,
    "badge-stapler": <path d="M-18 14H18V8H-18ZM-18 8V0L14 -13L19 -5L-8 4V8" fill="#F45050" />,
    "badge-plant": <><path d="M0 3Q-18 0 -15 -15Q-1 -13 0 3Q2 -17 16 -14Q17 0 0 3Z" fill="#26C281" /><path d="M-10 3H10L7 17H-7Z" fill="#F45050" /></>,
    "badge-trophy": <path d="M-10 -15H10V-4Q8 5 0 6Q-8 5 -10 -4ZM-10 -11H-17Q-17 -1 -8 0M10 -11H17Q17 -1 8 0M0 6V12M-9 16V12H9V16Z" fill="#FFCE32" />,
  };
  if (!id || !art[id]) return null;
  return <g transform="translate(266 92)" stroke={INK} strokeWidth="3" strokeLinejoin="round"><circle r="29" fill="#F6F4EE" strokeWidth="4" />{art[id]}</g>;
}

function Border({ id, uid }: { id?: string; uid: string }) {
  const r = { x: 4, y: 4, width: 312, height: 472, rx: 16, fill: "none" };
  switch (id) {
    case "border-paperclip": return <g><rect {...r} stroke={INK} strokeWidth="8" /><rect {...r} stroke="#D5D5D0" strokeWidth="5" strokeDasharray="20 7" strokeLinecap="round" /></g>;
    case "border-hazard": return <g><rect {...r} stroke={INK} strokeWidth="8" /><rect {...r} stroke="#FFCE32" strokeWidth="8" strokeDasharray="14 14" /></g>;
    case "border-ticket": return <g><rect {...r} stroke={INK} strokeWidth="8" /><rect {...r} stroke="#F6F4EE" strokeWidth="7" strokeDasharray="0 13" strokeLinecap="round" /></g>;
    case "border-chrome": return <g><rect {...r} stroke={INK} strokeWidth="8" /><rect {...r} stroke={`url(#${uid}m)`} strokeWidth="6" /></g>;
    default: return <rect {...r} stroke={INK} strokeWidth="6" />;
  }
}
