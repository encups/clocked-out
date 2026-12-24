/** Only ever redirect within this site. */
export function safeNext(value: unknown, fallback: string): string {
  return typeof value === "string" && /^\/(?![/\\])[\w\-/?=&#]*$/.test(value) ? value : fallback;
}
