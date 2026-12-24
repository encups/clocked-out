"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PartyCommand, PartyState } from "@/server/domain/party";

export interface PartyError { code: string; message: string }
/**
 * Polling is the source of truth and the heartbeat; Supabase Realtime, when
 * configured, only makes the next poll happen sooner.
 */
export function useParty(code: string) {
  const [state, setState] = useState<(PartyState & { at: number }) | null>(null);
  const [error, setError] = useState<PartyError | null>(null);
  const [offline, setOffline] = useState(false);
  const latest = useRef({ version: 0, seq: 0, applied: 0 });

  const call = useCallback(async (init?: RequestInit) => {
    const seq = ++latest.current.seq;
    let res: Response;
    try { res = await fetch(`/api/party/${code}`, init); } catch { setOffline(true); return null; }
    setOffline(false);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { error: { code: body.error ?? "internal", message: body.message ?? "Something broke." } as PartyError };
    // Drop answers that arrive out of order.
    if (body.phase && seq > latest.current.applied) { latest.current.applied = seq; setState({ ...body, at: performance.now() }); }
    return { body };
  }, [code]);

  const refresh = useCallback(async () => {
    const out = await call();
    if (out?.error) setError(out.error); else if (out) setError(null);
  }, [call]);

  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>, unsubscribe = () => {};
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const live = !!url && !!key;
    const loop = async () => { await refresh(); if (!stopped) timer = setTimeout(loop, live ? 3500 : 1300); };
    const now = () => { if (!document.hidden && !stopped) { clearTimeout(timer); void loop(); } };
    void loop();
    document.addEventListener("visibilitychange", now); window.addEventListener("online", now);
    if (live) void import("@supabase/supabase-js").then(({ createClient }) => {
      if (stopped) return;
      const client = createClient(url, key, { auth: { persistSession: false } });
      let queued: ReturnType<typeof setTimeout> | undefined;
      const channel = client.channel(`party:${code}`).on("broadcast", { event: "changed" }, () => { clearTimeout(queued); queued = setTimeout(now, 60); }).subscribe();
      unsubscribe = () => { clearTimeout(queued); void client.removeChannel(channel); };
    });
    return () => { stopped = true; clearTimeout(timer); unsubscribe(); document.removeEventListener("visibilitychange", now); window.removeEventListener("online", now); };
  }, [code, refresh]);

  const send = useCallback(async (c: PartyCommand): Promise<string | null> => {
    const out = await call({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) });
    return out === null ? "You're offline. Reconnecting..." : out.error?.message ?? null;
  }, [call]);
  return { state, error, offline, send, refresh };
}
