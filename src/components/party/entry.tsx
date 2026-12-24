"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useDevice, writeDevice } from "@/lib/device-store";

async function enter(body: object): Promise<{ code?: string; message?: string }> {
  try { const r = await fetch("/api/party", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); }
  catch { return { message: "The connection dropped. Try again." }; }
}
function useEntry(username: string | null) {
  const saved = useDevice("party-name", ""), [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const name = username ?? typed ?? saved;
  const go = async (body: object, done: (code: string) => void) => {
    setBusy(true); setError("");
    if (!username) writeDevice("party-name", name);
    const out = await enter({ ...body, name });
    if (out.code) done(out.code); else { setError(out.message ?? "Something broke."); setBusy(false); }
  };
  return { name, setName: setTyped, error, busy, go, field: (id: string) => username ? null : (
    <div><label htmlFor={id} className="mb-1 block font-semibold">Your name</label><input id={id} className="field" required maxLength={18} autoComplete="nickname" value={name} onChange={(e) => setTyped(e.target.value)} /></div>
  ) };
}
export function HostForm({ username }: { username: string | null }) {
  const router = useRouter(), e = useEntry(username), [rounds, setRounds] = useState(8), [seconds, setSeconds] = useState(25);
  return (
    <form className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); void e.go({ do: "create", rounds, seconds }, (c) => router.push(`/party/${c}`)); }}>
      {e.field("host-name")}
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor="rounds" className="mb-1 block font-semibold">Questions</label><select id="rounds" className="field" value={rounds} onChange={(x) => setRounds(+x.target.value)}>{[3, 5, 8, 12, 15].map((n) => <option key={n}>{n}</option>)}</select></div>
        <div><label htmlFor="seconds" className="mb-1 block font-semibold">Seconds each</label><select id="seconds" className="field" value={seconds} onChange={(x) => setSeconds(+x.target.value)}>{[15, 25, 40, 60].map((n) => <option key={n}>{n}</option>)}</select></div>
      </div>
      {e.error && <p role="alert" className="font-semibold text-red-deep">{e.error}</p>}
      <button className="btn btn-yellow w-full" disabled={e.busy}>{e.busy ? "Booking a room..." : "Create room"}</button>
    </form>
  );
}
export function JoinPartyForm({ username, code: fixed, onJoined }: { username: string | null; code?: string; onJoined?: () => void }) {
  const router = useRouter(), e = useEntry(username), [code, setCode] = useState(fixed ?? "");
  return (
    <form className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); void e.go({ do: "join", code }, (c) => (onJoined ? onJoined() : router.push(`/party/${c}`))); }}>
      {!fixed && <div><label htmlFor="room" className="mb-1 block font-semibold">Room code</label><input id="room" className="field !text-3xl uppercase tracking-widest" required maxLength={4} minLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false} value={code} onChange={(x) => setCode(x.target.value.toUpperCase())} /></div>}
      {e.field("join-name")}
      {e.error && <p role="alert" className="font-semibold text-red-deep">{e.error}</p>}
      <button className="btn btn-yellow w-full" disabled={e.busy}>{e.busy ? "Knocking..." : "Join party"}</button>
    </form>
  );
}
