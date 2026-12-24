/** All competition runs on UTC calendar days, written YYYY-MM-DD. */
export const DAY_MS = 86_400_000;
export const utcDate = (at: Date | number = Date.now()) => new Date(at).toISOString().slice(0, 10);
export const dayIndex = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
export const addDays = (date: string, n: number) => utcDate(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS);
export const nextResetMs = (now = Date.now()) => (Math.floor(now / DAY_MS) + 1) * DAY_MS;
export const daysBetween = (a: string, b: string) => dayIndex(b) - dayIndex(a);

export const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const weekday = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
