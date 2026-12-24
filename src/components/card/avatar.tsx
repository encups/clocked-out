import { AVATAR_PARTS, type AvatarConfig } from "@/lib/avatar";

const INK = "#171717";

/** Portrait on a 200×200 field; shoulders bleed off the bottom edge. */
export function AvatarArt({ a }: { a: AvatarConfig }) {
  const skin = AVATAR_PARTS.skin[a.skin], hair = AVATAR_PARTS.hairColor[a.hairColor], shirt = AVATAR_PARTS.shirt[a.shirt];
  const line = { stroke: INK, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  return (
    <g>
      {a.hair === 2 && <path d="M50 78Q46 24 100 22Q154 24 150 78L158 150H42Z" fill={hair} {...line} />}
      {a.hair === 4 && <circle cx="100" cy="20" r="17" fill={hair} {...line} />}
      <path d="M14 206Q18 158 66 150L100 164L134 150Q182 158 186 206Z" fill={shirt} {...line} />
      <path d="M82 128V150L100 168L118 150V128Z" fill={skin} {...line} />
      <path d="M82 150L100 168L84 180L70 151ZM118 150L100 168L116 180L130 151Z" fill="#FFFEFA" {...line} />
      <path d="M100 168L92 178L96 206H104L108 178Z" fill={INK} />
      <path d="M57 78V98Q60 140 100 144Q140 140 143 98V78Q142 36 100 34Q58 36 57 78Z" fill={skin} {...line} />
      <path d="M57 86Q45 84 47 98Q49 110 59 108M143 86Q155 84 153 98Q151 110 141 108" fill={skin} {...line} />
      {a.hair === 0 && <path d="M54 84Q46 26 104 24Q152 26 146 84L138 62Q104 66 84 48Q76 62 62 64Z" fill={hair} {...line} />}
      {a.hair === 1 && <path d="M57 74Q56 32 100 30Q144 32 143 74Q136 56 100 54Q64 56 57 74Z" fill={hair} {...line} />}
      {a.hair === 2 && <path d="M56 86Q52 34 100 32Q148 34 144 86Q134 60 112 52Q84 68 56 86Z" fill={hair} {...line} />}
      {a.hair === 3 && <path d="M56 82Q38 74 48 56Q42 38 62 36Q68 16 88 24Q102 10 116 24Q136 16 140 36Q160 40 152 58Q160 76 144 82Q140 60 122 62Q110 70 98 60Q84 70 76 62Q60 64 56 82Z" fill={hair} {...line} />}
      {a.hair === 4 && <path d="M55 82Q50 34 100 32Q150 34 145 82Q138 56 100 54Q62 56 55 82Z" fill={hair} {...line} />}
      {a.extra !== 4 && <Eyes face={a.face} />}
      <path d="M100 92L95 108H102" fill="none" {...line} strokeWidth={4} />
      {a.face === 0 && <path d="M86 124H114" fill="none" {...line} />}
      {a.face === 1 && <path d="M80 118H120Q116 134 100 134Q84 134 80 118ZM90 119V131M100 119V133M110 119V131" fill="#FFFEFA" {...line} strokeWidth={3.5} />}
      {a.face === 2 && <path d="M82 126L88 120L94 127L100 120L106 127L112 120L118 126" fill="none" {...line} strokeWidth={4} />}
      {a.face === 3 && <path d="M86 126Q102 118 116 122" fill="none" {...line} />}
      {a.extra === 1 && <path d="M62 82H94V104H62ZM106 82H138V104H106ZM94 90H106M62 88L55 86M138 88L145 86" fill="#FFFEFA" fillOpacity=".35" {...line} />}
      {a.extra === 2 && <path d="M50 92Q46 20 100 18Q154 20 150 92M43 84H56V110H43ZM144 84H157V110H144ZM50 110Q52 132 78 132" fill="none" {...line} strokeWidth={6} />}
      {a.extra === 3 && <path d="M52 62Q56 42 100 40Q144 42 148 62L172 72Q104 54 28 72Z" fill="#26C281" {...line} />}
      {a.extra === 4 && <path d="M54 84Q76 76 100 84Q124 76 146 84V98Q136 110 118 106L100 98L82 106Q64 110 54 98Z" fill="#4169E1" {...line} />}
    </g>
  );
}

function Eyes({ face }: { face: number }) {
  const s = { stroke: INK, strokeWidth: 4.5, strokeLinecap: "round" as const };
  if (face === 2) return <g><circle cx="79" cy="93" r="8" fill="#FFFEFA" {...s} /><circle cx="121" cy="93" r="8" fill="#FFFEFA" {...s} /><circle cx="79" cy="93" r="2.5" fill={INK} /><circle cx="121" cy="93" r="2.5" fill={INK} /></g>;
  if (face === 3) return <g><path d="M69 90H89M111 90H131M68 78L88 82M112 76L132 72" fill="none" {...s} /><circle cx="81" cy="94" r="4" fill={INK} /><circle cx="123" cy="94" r="4" fill={INK} /></g>;
  if (face === 1) return <path d="M70 95Q79 85 88 95M112 95Q121 85 130 95" fill="none" {...s} />;
  return <g><circle cx="79" cy="94" r="4.5" fill={INK} /><circle cx="121" cy="94" r="4.5" fill={INK} /><path d="M69 81H89M111 81H131" {...s} /></g>;
}

export function Avatar({ a, className = "size-12", bg = "#EBE5D3" }: { a: AvatarConfig; className?: string; bg?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <rect width="200" height="200" fill={bg} />
      <AvatarArt a={a} />
    </svg>
  );
}
