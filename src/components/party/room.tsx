"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { readAvatar } from "@/lib/avatar";
import { shareText } from "@/lib/share";
import type { PartyCommand, PartyState, Side } from "@/server/domain/party";
import { ClockIcon } from "../brand/wordmark";
import { Avatar } from "../card/avatar";
import { JoinPartyForm } from "./entry";
import { useParty } from "./use-party";

type S = PartyState & { at: number };
type Send = (c: PartyCommand) => void;

export function PartyRoom({ code, username }: { code: string; username: string | null }) {
  const router = useRouter(), { state, error, offline, send, refresh } = useParty(code);
  const [note, setNote] = useState(""), [leaving, setLeaving] = useState(false);
  const act: Send = (c) => void send(c).then((e) => setNote(e ?? ""));
  const leave = async (c: PartyCommand) => { await send(c); router.push("/party"); };
  if (error?.code === "not_in_room") return <Shell code={code}><div className="sheet mx-auto w-full max-w-md p-6"><h1 className="mb-5 text-4xl">Join the party</h1><JoinPartyForm username={username} code={code} onJoined={refresh} /></div></Shell>;
  if (error && error.code !== "internal") return <Shell code={code}><div className="sheet mx-auto max-w-md p-6"><h1 className="text-4xl">Party&apos;s over</h1><p className="my-4">{error.message}</p><Link href="/party" className="btn btn-yellow w-full">Back to Mandatory Fun</Link></div></Shell>;
  if (!state) return <Shell code={code}><p className="text-center font-type text-lg" role="status">Finding the room...</p></Shell>;
  const s = state;
  return (
    <Shell code={code} right={<button type="button" className="min-h-11 px-2 font-cond text-lg font-bold hover:text-yellow" onClick={() => setLeaving(!leaving)}>Leave</button>}>
      <div className="mx-auto w-full max-w-2xl" data-testid="party" data-phase={s.phase}>
        {offline && <p role="alert" className="mb-3 bg-red px-4 py-2 font-semibold">Connection lost. Reconnecting...</p>}
        {leaving && <div className="sheet mb-4 flex flex-wrap items-center gap-3 p-4"><p className="w-full font-semibold">{s.me.host ? "Leave and pass hosting to someone else, or end it for everyone?" : "Leave the party? Your score goes with you."}</p>
          <button type="button" className="btn btn-red btn-sm" onClick={() => leave({ do: "leave" })}>Leave</button>{s.me.host && <button type="button" className="btn btn-paper btn-sm" onClick={() => leave({ do: "end" })}>End party</button>}<button type="button" className="btn btn-paper btn-sm" onClick={() => setLeaving(false)}>Stay</button></div>}
        {s.phase === "lobby" && <Lobby s={s} act={act} />}
        {s.phase === "question" && <Ask key={`${s.gameNumber}-${s.round}`} s={s} act={act} />}
        {s.phase === "reveal" && <Reveal s={s} act={act} />}
        {s.phase === "final" && <Final s={s} act={act} />}
        <p role="alert" className="mt-3 min-h-6 text-center font-semibold">{note}</p>
      </div>
    </Shell>
  );
}
function Shell({ code, right, children }: { code: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#8FE3BE]">
      <header className="on-dark flex h-14 items-center justify-between bg-ink px-3 text-paper"><Link href="/party" className="flex min-h-11 items-center" aria-label="Back to Party"><ClockIcon className="size-8" /></Link><p className="font-display text-xl uppercase">Water Cooler <span className="ml-2 text-yellow">{code}</span></p><div className="min-w-11 text-right">{right}</div></header>
      <main className="flex flex-1 flex-col justify-center px-4 py-6">{children}</main>
    </div>
  );
}
function Lobby({ s, act }: { s: S; act: Send }) {
  const [note, setNote] = useState(""), me = s.players.find((p) => p.id === s.me.id)!, here = s.players.filter((p) => p.online);
  const waiting = here.filter((p) => !p.ready && !p.host).length;
  return (
    <>
      <div className="text-center"><p className="font-semibold">Room code</p><h1 className="text-[7rem] leading-none tracking-wide md:text-[10rem]" data-testid="room-code">{s.code}</h1>
        <button type="button" className="btn btn-paper btn-sm mt-3" onClick={async () => { const o = await shareText(`Mandatory fun. Room ${s.code}.`, `${location.origin}/party/${s.code}`); setNote(o === "copied" ? "Link copied." : o === "failed" ? "Read out the code instead." : ""); }}>Share link</button><p role="status" className="min-h-6 font-semibold">{note}</p></div>
      <p className="mb-3 text-center text-lg">Answer honestly, then guess what most people said. {s.totalRounds} questions, {s.questionSeconds} seconds each.</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{s.players.map((p) => (
        <li key={p.id} className={`sheet flex items-center gap-2.5 p-2 ${p.online ? "" : "opacity-60"}`}><Avatar a={readAvatar(p.avatar)} className="size-12 shrink-0 border-2 border-ink" />
          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block text-base">{!p.online ? "Away" : p.host ? "Host" : p.ready ? "Ready" : "Not ready"}</span></span>
          {s.me.host && p.id !== s.me.id && <button type="button" className="grid size-11 shrink-0 place-items-center font-display text-xl hover:text-red-deep" aria-label={`Remove ${p.name}`} onClick={() => act({ do: "kick", player: p.id })}>X</button>}</li>
      ))}</ul>
      <div className="mt-6">{s.me.host
        ? <><button type="button" className="btn btn-ink w-full !min-h-16 !text-3xl" disabled={here.length < 2 || waiting > 0} onClick={() => act({ do: "start" })}>Start the fun</button><p className="mt-3 text-center font-semibold">{here.length < 2 ? "Waiting for at least one more person." : waiting ? `Waiting on ${waiting} ${waiting === 1 ? "person" : "people"} to get ready.` : "Everyone is ready."}</p></>
        : <><button type="button" className={`btn w-full !min-h-16 !text-3xl ${me.ready ? "btn-paper" : "btn-yellow"}`} onClick={() => act({ do: "ready", ready: !me.ready })}>{me.ready ? "Not ready" : "I'm ready"}</button><p className="mt-3 text-center font-semibold">{me.ready ? "Waiting for the host to start." : "The host starts when everyone is ready."}</p></>}</div>
    </>
  );
}
function TimeLeft({ s }: { s: S }) {
  const [ms, setMs] = useState(s.msLeft ?? 0);
  useEffect(() => { const f = () => setMs(Math.max(0, (s.msLeft ?? 0) - (performance.now() - s.at))); const id = setInterval(f, 200); return () => clearInterval(id); }, [s]);
  return <span role="timer" className={`font-display text-4xl tabular-nums ${ms < 6000 ? "text-red-deep" : ""}`}>{Math.ceil(ms / 1000)}</span>;
}
const TONE = { a: "bg-red", b: "bg-yellow" };
function Ask({ s, act }: { s: S; act: Send }) {
  const [answer, setAnswer] = useState<Side | null>(null), [sent, setSent] = useState(false);
  const q = s.question!, locked = s.me.answer !== null, waiting = s.players.filter((p) => p.online && !p.submitted);
  const pick = (side: Side) => { if (locked || sent) return; if (!answer) setAnswer(side); else { setSent(true); act({ do: "answer", round: s.round, answer, prediction: side }); } };
  return (
    <>
      <div className="flex items-center justify-between"><p className="font-semibold">Question {s.round} of {s.totalRounds}</p><TimeLeft s={s} /></div>
      <h1 className="mt-2 text-5xl md:text-7xl">{q.prompt}</h1>
      {locked ? (
        <div className="sheet mt-6 p-6"><p className="font-display text-3xl uppercase">Answer sealed.</p><p className="mt-2">You said &ldquo;{q[s.me.answer!]}&rdquo; and guessed most would say &ldquo;{q[s.me.prediction!]}&rdquo;.</p>
          <p className="mt-4 font-semibold" role="status">{waiting.length ? `Waiting for ${waiting.map((p) => p.name).join(", ")}.` : "Counting..."}</p></div>
      ) : (
        <>
          <p className="mt-5 text-xl font-semibold" aria-live="polite">{answer ? "Now guess: what did most people pick?" : "What do you pick? Nobody will see this."}</p>
          <div className="mt-3 grid gap-4">{(["a", "b"] as const).map((x) => (
            <button key={`${x}${answer}`} type="button" data-side={x} disabled={sent} onClick={() => pick(x)} className={`btn ${TONE[x]} !min-h-28 w-full !justify-start !px-5 text-left font-body !text-2xl !font-bold !normal-case !leading-tight`}>{q[x]}</button>
          ))}</div>
          {answer && !sent && <button type="button" className="mt-4 min-h-11 font-semibold underline underline-offset-4" onClick={() => setAnswer(null)}>Change my own answer</button>}
        </>
      )}
      {s.me.host && <button type="button" className="mt-6 min-h-11 font-semibold underline underline-offset-4" onClick={() => act({ do: "next" })}>Close question now</button>}
    </>
  );
}
function Reveal({ s, act }: { s: S; act: Send }) {
  const r = s.reveal!, q = s.question!, total = r.a + r.b, still = useReducedMotion(), mine = s.players.find((p) => p.id === s.me.id)?.gained ?? 0;
  return (
    <>
      <div className="flex items-center justify-between"><p className="font-semibold">Question {s.round} of {s.totalRounds}</p><TimeLeft s={s} /></div>
      <h1 className="mt-2 text-4xl md:text-6xl">{q.prompt}</h1>
      <div className="mt-5 grid gap-3">{(["a", "b"] as const).map((x) => (
        <div key={x} className={`relative overflow-hidden border-[3px] border-ink bg-sheet ${r.majority === x ? "" : "opacity-90"}`}>
          <motion.div className={`absolute inset-y-0 left-0 ${TONE[x]}`} initial={{ width: still ? `${total ? (r[x] / total) * 100 : 0}%` : 0 }} animate={{ width: `${total ? (r[x] / total) * 100 : 0}%` }} transition={{ duration: 0.6, ease: "easeOut" }} />
          <div className="relative flex min-h-20 items-center justify-between gap-4 px-4 py-3"><span className="text-xl font-bold leading-tight">{q[x]}</span><span className="font-display text-5xl">{r[x]}</span></div></div>
      ))}</div>
      <p className="mt-4 text-center font-display text-3xl uppercase" role="status">{r.majority === "none" ? "Nobody answered. Noted." : r.majority === "split" ? "Split office. Half points." : mine ? `You read the room. +${mine}` : "You misread the room."}</p>
      <Scores s={s} />
      {s.me.host ? <button type="button" className="btn btn-ink mt-5 w-full" onClick={() => act({ do: "next" })}>{s.round >= s.totalRounds ? "Final standings" : "Next question"}</button> : <p className="mt-4 text-center font-semibold">Next up in a moment.</p>}
    </>
  );
}
function Scores({ s }: { s: S }) {
  const list = [...s.players].sort((a, b) => b.score - a.score);
  return <ol className="sheet mt-4 px-4" data-testid="party-scores">{list.map((p) => <li key={p.id} className="flex items-center gap-3 border-b border-ink/20 py-1.5 last:border-0"><span className="w-6 font-display text-xl">{1 + list.filter((x) => x.score > p.score).length}</span><span className={`min-w-0 flex-1 truncate ${p.id === s.me.id ? "font-bold" : ""}`}>{p.name}{!p.online && " (away)"}</span>{!!p.gained && <span className="font-semibold text-green-deep">+{p.gained}</span>}<span className="font-display text-2xl">{p.score}</span></li>)}</ol>;
}
function Final({ s, act }: { s: S; act: Send }) {
  const top = Math.max(...s.players.map((p) => p.score)), winners = s.players.filter((p) => p.score === top);
  return (
    <>
      <div className="text-center"><p className="text-lg font-semibold">{winners.length > 1 ? "Joint winners" : "Winner"}</p><h1 className="break-words text-6xl md:text-8xl">{winners.map((w) => w.name).join(" & ")}</h1>
        <div className="mt-4 flex justify-center gap-3">{winners.slice(0, 3).map((w) => <Avatar key={w.id} a={readAvatar(w.avatar)} bg="#FFCE32" className="size-28 border-[3px] border-ink" />)}</div><p className="mt-3 text-lg">Alarmingly in touch with the office.</p></div>
      <Scores s={s} />
      {s.me.host ? <button type="button" className="btn btn-yellow mt-5 w-full" onClick={() => act({ do: "rematch" })}>Rematch</button> : <p className="mt-5 text-center font-semibold">The host can call a rematch.</p>}
    </>
  );
}
