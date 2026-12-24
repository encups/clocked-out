/**
 * Owns every listener, timer and animation frame a game creates, so a single
 * dispose() is guaranteed to leave nothing running.
 */
export class Lifecycle {
  private cleanups = new Set<() => void>();
  private disposed = false;

  get active() { return this.cleanups.size; }
  get isDisposed() { return this.disposed; }

  private track(cleanup: () => void) {
    if (this.disposed) { cleanup(); return () => {}; }
    const run = () => { if (this.cleanups.delete(run)) cleanup(); };
    this.cleanups.add(run);
    return run;
  }

  on<E extends Event = Event>(target: EventTarget, type: string, fn: (e: E) => void, options?: AddEventListenerOptions) {
    if (this.disposed) return () => {};
    target.addEventListener(type, fn as EventListener, options);
    return this.track(() => target.removeEventListener(type, fn as EventListener, options));
  }

  timeout(fn: () => void, ms: number) {
    if (this.disposed) return () => {};
    const id = setTimeout(() => { done(); fn(); }, ms);
    const done = this.track(() => clearTimeout(id));
    return done;
  }

  /** Runs until cancelled or disposed. `dt` is capped so a hitch can't teleport things. */
  loop(fn: (now: number, dt: number) => void) {
    if (this.disposed) return () => {};
    let id = 0, last = performance.now(), live = true;
    const step = (now: number) => {
      if (!live) return;
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      fn(now, dt);
      if (live) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return this.track(() => { live = false; cancelAnimationFrame(id); });
  }

  add(cleanup: () => void) { return this.track(cleanup); }

  dispose() {
    this.disposed = true;
    for (const c of [...this.cleanups]) c();
    this.cleanups.clear();
  }
}

/** Game time: stops while paused. Takes a time source so tests can drive it. */
export class GameClock {
  private accumulated = 0;
  private startedAt: number | null = null;
  constructor(private now: () => number = () => performance.now()) {}
  get running() { return this.startedAt !== null; }
  start() { if (this.startedAt === null) this.startedAt = this.now(); }
  stop() {
    if (this.startedAt !== null) this.accumulated += this.now() - this.startedAt;
    this.startedAt = null;
  }
  reset() { this.accumulated = 0; if (this.startedAt !== null) this.startedAt = this.now(); }
  /** Elapsed at a given timestamp, e.g. an input event's, for sub-frame accuracy. */
  elapsed(at = this.now()) {
    return Math.max(0, this.accumulated + (this.startedAt === null ? 0 : at - this.startedAt));
  }
}

/** Event timestamps share performance.now's timebase, except in a few old browsers. */
export function eventTime(e: Event): number {
  const now = performance.now();
  return e.timeStamp > 0 && e.timeStamp <= now && now - e.timeStamp < 250 ? e.timeStamp : now;
}
