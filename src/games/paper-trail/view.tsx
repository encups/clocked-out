"use client";
import { useEffect, useRef, useState } from "react";
import type { GameViewProps } from "../sdk/types";
import { useTimed } from "../sdk/use-timed";
import { GAP_MS, LIMIT_MS, adjacent, applyPath, connectedCount, emptyPaths, isConnected, type PaperConfig, type PaperLog, type Paths } from "./logic";

const INK = "#171717", U = 100;
const COLORS = ["#D92F2F", "#4169E1", "#0C8A55", "#D97A00", "#171717", "#C2378A", "#0A8FA3"];

export function PaperTrailView({ config, paused, onComplete }: GameViewProps<PaperConfig, PaperLog>) {
  const [level, setLevel] = useState(0);
  const [paths, setPaths] = useState<Paths>(() => emptyPaths(config.puzzles[0]));
  const [draft, setDraft] = useState<{ p: number; c: number[] } | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const board = useRef<SVGSVGElement>(null);
  const strokes = useRef<PaperLog["strokes"]>([]);
  const sent = useRef(false);
  const submit = (end: number) => { if (!sent.current) { sent.current = true; onComplete({ strokes: strokes.current, end }); } };
  const { now, elapsed } = useTimed(LIMIT_MS, paused, () => submit(LIMIT_MS));

  const z = config.puzzles[level], { size } = z;
  const locked = paused || closed;

  // The next folder opens on game time, so a pause here holds it back too.
  const [openAt, setOpenAt] = useState(0);
  if (closed && now >= openAt && level + 1 < config.puzzles.length) {
    setLevel(level + 1); setPaths(emptyPaths(config.puzzles[level + 1])); setClosed(false); setCursor(null);
  }

  const begin = (cell: number) => {
    if (locked) return false;
    const end = z.pairs.findIndex((q) => q.a === cell || q.b === cell);
    if (end >= 0) { setDraft({ p: end, c: [cell] }); return true; }
    const p = paths.findIndex((q) => q.includes(cell));
    if (p < 0) return false;
    setDraft({ p, c: paths[p].slice(0, paths[p].indexOf(cell) + 1) });
    return true;
  };
  /** Walks toward `cell`, so fast drags that skip cells still connect. */
  const extend = (d: { p: number; c: number[] }, cell: number) => {
    let c = d.c;
    for (let guard = 0; guard < size * 2 && c[c.length - 1] !== cell; guard++) {
      const tip = c[c.length - 1], pair = z.pairs[d.p];
      const back = c.indexOf(cell);
      if (back >= 0) { c = c.slice(0, back + 1); break; }
      if (tip === (c[0] === pair.a ? pair.b : pair.a)) break;
      const dx = (cell % size) - (tip % size), dy = Math.floor(cell / size) - Math.floor(tip / size);
      const steps = (Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), Math.sign(dy) * size] : [Math.sign(dy) * size, Math.sign(dx)]).filter(Boolean);
      const next = steps.map((s) => tip + s).find((n) => adjacent(size, tip, n) && !c.includes(n)
        && !z.pairs.some((o, j) => j !== d.p && (o.a === n || o.b === n)));
      if (next === undefined) break;
      c = [...c, next];
    }
    return c === d.c ? d : { ...d, c };
  };
  const commit = (d: { p: number; c: number[] }) => {
    setDraft(null);
    if (locked || sent.current || (d.c.length < 2 && !paths[d.p].length)) return;
    if (d.c.join() === paths[d.p].join()) return;
    const t = elapsed();
    strokes.current.push({ ...d, t });
    const next = applyPath(paths, d.p, d.c);
    setPaths(next);
    if (connectedCount(z, next) === z.pairs.length) {
      setClosed(true); setOpenAt(t + GAP_MS);
      if (level + 1 === config.puzzles.length) submit(t);
    }
  };
  const cellAt = (e: React.PointerEvent) => {
    const r = board.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * size), y = Math.floor(((e.clientY - r.top) / r.height) * size);
    return x < 0 || y < 0 || x >= size || y >= size ? null : y * size + x;
  };
  const onKey = (e: React.KeyboardEvent) => {
    const move = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const at = cursor ?? 0;
    if (move !== undefined) {
      e.preventDefault();
      const to = at + move;
      if (to < 0 || to >= size * size || !adjacent(size, at, to)) return;
      if (draft) {
        const d = extend(draft, to);
        setDraft(d); setCursor(d.c[d.c.length - 1]);
      } else setCursor(to);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault(); setCursor(at);
      if (draft) commit(draft); else begin(at);
    } else if (e.key === "Escape") setDraft(null);
  };
  useEffect(() => { board.current?.focus({ preventScroll: true }); }, []);

  const shown = draft ? applyPath(paths, draft.p, draft.c) : paths;
  const left = Math.ceil((LIMIT_MS - now) / 1000);
  const mid = (c: number) => [(c % size) * U + U / 2, Math.floor(c / size) * U + U / 2];
  return (
    <div className="mx-auto flex h-full max-w-xl select-none flex-col justify-center gap-3 p-3 md:p-5" data-testid="paper-surface">
      <div className="flex items-end justify-between">
        <h2 className="text-3xl">Folder {level + 1} of {config.puzzles.length}</h2>
        <p className="font-semibold">{connectedCount(z, shown)} of {z.pairs.length} pairs</p>
        <p className={`font-display text-3xl tabular-nums ${left <= 20 ? "text-red-deep" : ""}`} role="timer" aria-label={`${left} seconds left`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
      </div>
      <div className="relative mx-auto aspect-square w-full max-w-[min(100%,calc(100dvh-14rem))]">
        <svg ref={board} viewBox={`-4 -4 ${size * U + 8} ${size * U + 8}`} tabIndex={0} role="application"
          aria-label={`Document grid, ${size} by ${size}. ${connectedCount(z, paths)} of ${z.pairs.length} pairs connected.${cursor !== null ? ` Row ${Math.floor(cursor / size) + 1}, column ${(cursor % size) + 1}.` : ""}`}
          className="h-full w-full touch-none" onKeyDown={onKey}
          onPointerDown={(e) => {
            const c = cellAt(e);
            if (c === null || !begin(c)) return;
            e.currentTarget.setPointerCapture(e.pointerId); setCursor(null);
          }}
          onPointerMove={(e) => { const c = draft && cursor === null ? cellAt(e) : null; if (c !== null && draft) setDraft(extend(draft, c)); }}
          onPointerUp={() => { if (draft && cursor === null) commit(draft); }}
          onPointerCancel={() => setDraft(null)}>
          <rect x="0" y="0" width={size * U} height={size * U} fill="#FFF9E6" stroke={INK} strokeWidth="7" />
          <path d={Array.from({ length: size - 1 }, (_, i) => `M${(i + 1) * U} 0V${size * U}M0 ${(i + 1) * U}H${size * U}`).join("")} stroke="#CDB27A" strokeWidth="3" />
          {shown.map((c, p) => c.length > 1 && (
            <g key={p} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <polyline points={c.map((q) => mid(q).join()).join(" ")} stroke={COLORS[p]} strokeWidth={isConnected(z, shown, p) ? 40 : 30} />
              {isConnected(z, shown, p) && <polyline points={c.map((q) => mid(q).join()).join(" ")} stroke="#fff" strokeOpacity=".5" strokeWidth="4" strokeDasharray="2 16" />}
            </g>
          ))}
          {z.pairs.flatMap((pair, p) => [pair.a, pair.b].map((c) => {
            const [x, y] = mid(c);
            return (
              <g key={c} transform={`translate(${x} ${y})`} data-end={c} data-pair={p}>
                <path d="M-29 -37H15L31 -21V37H-29Z" fill="#FFFEFA" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
                <path d="M-29 14H31V37H-29Z" fill={COLORS[p]} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
                <text y="6" textAnchor="middle" fontFamily="Anton, Impact, sans-serif" fontSize="38" fill={INK}>{"ABCDEFG"[p]}</text>
              </g>
            );
          }))}
          {cursor !== null && <rect x={(cursor % size) * U + 5} y={Math.floor(cursor / size) * U + 5} width={U - 10} height={U - 10} fill="none" stroke="#4169E1" strokeWidth="8" strokeDasharray={draft ? "14 8" : undefined} />}
        </svg>
        {closed && <div className="pointer-events-none absolute inset-0 grid place-items-center"><span className="stamp stamp-in bg-[#FFF9E6] !px-6 !py-3 !text-6xl text-green-deep">Filed</span></div>}
      </div>
      <button type="button" className="btn btn-paper btn-sm mx-auto" disabled={locked} onClick={() => submit(elapsed())}>Stop here and submit</button>
    </div>
  );
}
