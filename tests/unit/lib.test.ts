import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameClock, Lifecycle } from "@/games/sdk/lifecycle";
import { addDays, dayIndex, daysBetween, nextResetMs, utcDate } from "@/lib/dates";
import { computeRatings, levelForXp, levelProgress, liveStreak, nextStreak } from "@/lib/progression";
import { safeNext } from "@/lib/safe-next";
import { gameById } from "@/games/registry";

describe("Lifecycle", () => {
  let frames: Map<number, FrameRequestCallback>;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    frames = new Map(); let id = 0;
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => { frames.set(++id, f); return id; });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("releases every listener, timer and frame on dispose", () => {
    const life = new Lifecycle(), target = new EventTarget(), heard = vi.fn(), late = vi.fn();
    life.on(target, "ping", heard); life.timeout(late, 50); life.loop(() => {});
    target.dispatchEvent(new Event("ping"));
    expect(life.active).toBe(3);
    life.dispose();
    target.dispatchEvent(new Event("ping")); vi.advanceTimersByTime(100);
    expect(heard).toHaveBeenCalledTimes(1); expect(late).not.toHaveBeenCalled();
    expect(frames.size).toBe(0); expect(life.active).toBe(0);
  });
  it("refuses new work after dispose, and survives disposing inside a frame", () => {
    const life = new Lifecycle();
    life.loop(() => life.dispose());
    const [id, f] = [...frames][0]; frames.delete(id); f(16);
    life.loop(() => {}); life.timeout(() => {}, 1); life.on(new EventTarget(), "x", () => {});
    expect(frames.size).toBe(0); expect(life.active).toBe(0); expect(vi.getTimerCount()).toBe(0);
  });
});

it("GameClock excludes paused time", () => {
  let t = 0; const c = new GameClock(() => t);
  c.start(); t = 100; c.stop(); t = 900; expect(c.elapsed()).toBe(100);
  c.start(); t = 950; expect(c.elapsed()).toBe(150); expect(c.elapsed(920)).toBe(120);
  c.reset(); t = 960; expect(c.elapsed()).toBe(10);
});

it("dates use UTC days", () => {
  expect(utcDate(Date.UTC(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
  expect(nextResetMs(Date.UTC(2026, 0, 1, 13))).toBe(Date.UTC(2026, 0, 2));
  expect(dayIndex("1970-01-02")).toBe(1);
});

it("levels and streaks", () => {
  expect([0, 99, 100, 299, 300, 600].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 4]);
  expect(levelProgress(150)).toMatchObject({ level: 2, into: 50, needed: 200 });
  expect(nextStreak(4, "2026-01-01", "2026-01-02", "2026-01-01")).toBe(5);
  expect(nextStreak(4, "2025-12-30", "2026-01-02", "2026-01-01")).toBe(1);
  expect(nextStreak(4, "2026-01-02", "2026-01-02", "2026-01-01")).toBe(4);
  expect(liveStreak(9, "2026-01-01", "2026-01-05", "2026-01-04")).toBe(0);
});

describe("ratings", () => {
  const w = (id: string) => gameById(id)!.skills;
  it("shows nothing without data and stays provisional until there is enough", () => {
    expect(computeRatings([], w).overall).toEqual({ value: null, provisional: true });
    const one = computeRatings([{ gameId: "mandatory-training", normalized: 100 }], w);
    expect(one.skills.memory.provisional).toBe(true);
    expect(one.skills.memory.value).toBeLessThan(80);
    expect(one.skills.strategy.value).toBeNull();
  });
  it("rises with sustained performance and caps at 99", () => {
    const many = (n: number) => computeRatings(Array.from({ length: 12 }, () => ({ gameId: "mandatory-training" as const, normalized: n })), w).skills.memory;
    expect(many(100).value).toBeGreaterThan(92); expect(many(100).value).toBeLessThanOrEqual(99);
    expect(many(20).value).toBeLessThan(60); expect(many(100).provisional).toBe(false);
  });
});

it("safeNext never leaves the site", () => {
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", null]) expect(safeNext(bad, "/desk")).toBe("/desk");
  expect(safeNext("/join/ABC123", "/desk")).toBe("/join/ABC123");
});
