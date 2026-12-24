import "server-only";
import { isLocal } from "./env";

/**
 * Tells everyone in a room to refetch. Carries no game data, so it leaks nothing
 * and a lost message only costs one polling interval. Local mode just polls.
 */
export async function pingRoom(code: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (isLocal() || !url || !key) return;
  await fetch(`${url}/realtime/v1/api/broadcast`, {
    method: "POST", signal: AbortSignal.timeout(1500),
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ topic: `party:${code}`, event: "changed", payload: {} }] }),
  }).catch((e) => console.warn("realtime ping failed", (e as Error).name));
}
