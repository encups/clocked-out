"use client";
import { useSyncExternalStore } from "react";

/** Small per-device values: practice bests and favourites. Never ranked data. */
const listeners = new Set<() => void>();
const cache = new Map<string, unknown>();

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let v = fallback;
  try { const raw = localStorage.getItem(`co:${key}`); if (raw) v = JSON.parse(raw) as T; } catch { /* private mode */ }
  cache.set(key, v);
  return v;
}
export function writeDevice<T>(key: string, value: T) {
  cache.set(key, value);
  try { localStorage.setItem(`co:${key}`, JSON.stringify(value)); } catch { /* kept in memory */ }
  listeners.forEach((l) => l());
}
export function useDevice<T>(key: string, fallback: T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => read(key, fallback), () => fallback);
}
export const EMPTY_BESTS: Record<string, number> = {};
export const NO_FAVORITES: string[] = [];
export function recordPracticeBest(gameId: string, score: number): boolean {
  const bests = read("practice-best", EMPTY_BESTS);
  if (score <= (bests[gameId] ?? -1)) return false;
  writeDevice("practice-best", { ...bests, [gameId]: score });
  return true;
}
