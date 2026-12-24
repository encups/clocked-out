"use client";
import Link from "next/link";
import { useState } from "react";
import type { Category, GameId } from "@/games/sdk/types";
import { EMPTY_BESTS, NO_FAVORITES, useDevice, writeDevice } from "@/lib/device-store";
import { Icon } from "../ui/icons";
import { GameCover } from "./cover";

export interface ArcadeEntry {
  id: GameId; name: string; tagline: string; category: Category; duration: string; premium: boolean; isToday: boolean;
  mine: number | null; top: number | null; topName: string | null;
}
const LABEL: Record<Category, string> = { timing: "Timing", sorting: "Sorting", memory: "Memory", puzzle: "Puzzle", physics: "Physics" };

export function ArcadeLibrary({ games }: { games: ArcadeEntry[] }) {
  const [filter, setFilter] = useState<Category | "all" | "favorites">("all");
  const favorites = useDevice("favorites", NO_FAVORITES), bests = useDevice("practice-best", EMPTY_BESTS);
  const toggle = (id: string) => writeDevice("favorites", favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id]);
  const shown = games.filter((g) => filter === "all" || (filter === "favorites" ? favorites.includes(g.id) : g.category === filter));
  const options = [["all", "All"], ["favorites", "Favorites"], ...games.map((g) => [g.category, LABEL[g.category]])] as [typeof filter, string][];
  return (
    <>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter games">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)}
            className={`min-h-11 rounded-[3px] border-2 border-ink px-4 font-cond text-lg font-bold ${filter === v ? "bg-ink text-paper" : "bg-sheet hover:bg-manila"}`}>{l}</button>
        ))}
      </div>
      {shown.length === 0 && <p className="mt-8 text-lg">No favorites yet. Tap a game&apos;s star to keep it here on this device.</p>}
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 lg:grid-cols-5">
        {shown.map((g) => (
          <li key={g.id}>
            <Link href={`/play/${g.id}`} className="group block" aria-label={`Practice ${g.name}`}>
              <GameCover id={g.id} className="w-full border-[3px] border-ink transition-transform duration-150 group-hover:-translate-y-1.5" />
              <h2 className="mt-3 text-2xl group-hover:underline">{g.name}</h2>
              <p className="text-base leading-snug">{g.tagline}</p>
            </Link>
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="text-base text-muted">{LABEL[g.category]}, {g.duration}. {g.premium ? "Executive" : "Free"}.</p>
              <button type="button" onClick={() => toggle(g.id)} aria-pressed={favorites.includes(g.id)} aria-label={`Favorite ${g.name}`}
              className="grid size-11 shrink-0 place-items-center rounded-[3px] border-2 border-ink bg-sheet hover:bg-yellow">
              <Icon name="star" filled={favorites.includes(g.id)} />
            </button>
            </div>
            <dl className="mt-2 border-t-2 border-ink pt-1.5 text-base">
              <Line k="Practice best" v={bests[g.id] ?? null} />
              <Line k="Ranked best" v={g.mine} />
              <Line k={g.topName ? `Top: ${g.topName}` : "Top ranked"} v={g.top} />
            </dl>
            {g.isToday && <Link href="/play/daily" className="link mt-1 inline-block py-1">Today&apos;s assignment</Link>}
          </li>
        ))}
      </ul>
    </>
  );
}
const Line = ({ k, v }: { k: string; v: number | null }) => (
  <div className="flex items-baseline justify-between gap-2"><dt className="truncate">{k}</dt><dd className="font-display text-lg">{v ?? "--"}</dd></div>
);
