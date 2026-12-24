import { randomInt } from "node:crypto";
import { QUESTIONS, type Question } from "@/games/water-cooler/questions";
import type { AvatarConfig } from "@/lib/avatar";
import { one, type Database, type Sql } from "../db/types";
import { AppError } from "../errors";

/**
 * Water Cooler. The database row is the game: every request first lets the
 * server clock move the room forward, so no timer has to stay alive between
 * requests and no client can hold a round open or peek at answers.
 */
export const MAX_PLAYERS = 16, MIN_PLAYERS = 2;
const OFFLINE_AFTER_S = 15, REVEAL_S = 14;
const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export type Side = "a" | "b";
type Phase = "lobby" | "question" | "reveal" | "final" | "closed";

interface Room {
  id: string; code: string; phase: Phase; round_index: number; total_rounds: number; question_seconds: number;
  phase_ends_at: string | null; game_number: number; used_questions: number[]; version: number; due: boolean;
}
interface Participant {
  id: string; identity: string; display_name: string; avatar: AvatarConfig; is_host: boolean; is_ready: boolean;
  removed: boolean; score: number; online: boolean; stale: boolean;
}
interface Round { id: string; question_id: number; majority: Side | "split" | "none" | null }
interface Response { participant_id: string; answer: Side; prediction: Side; points: number }

export interface PartyState {
  code: string; phase: Phase; version: number; round: number; totalRounds: number; questionSeconds: number;
  msLeft: number | null; gameNumber: number; question: Question | null;
  players: { id: string; name: string; avatar: AvatarConfig; host: boolean; ready: boolean; online: boolean; score: number; submitted: boolean; gained: number | null }[];
  me: { id: string; host: boolean; answer: Side | null; prediction: Side | null };
  reveal: { a: number; b: number; majority: Side | "split" | "none" } | null;
}
export interface PartyIdentity { identity: string; profileId: string | null }

const ROOM = `select *, coalesce(phase_ends_at <= now(), false) as due from public.party_rooms`;
const PEOPLE = `select *, last_seen > now() - interval '${OFFLINE_AFTER_S} seconds' as online, last_seen < now() - interval '3 seconds' as stale
  from public.party_participants where room_id = $1 and not removed order by seat`;
const people = (sql: Sql, roomId: string) => sql.query<Participant>(PEOPLE, [roomId]);
const roundOf = (sql: Sql, r: Room) => one<Round>(sql,
  "select * from public.party_rounds where room_id = $1 and game_number = $2 and round_index = $3", [r.id, r.game_number, r.round_index]);
const answers = (sql: Sql, roundId: string) => sql.query<Response>("select * from public.party_responses where round_id = $1", [roundId]);
const bump = (sql: Sql, id: string) => sql.query("update public.party_rooms set version = version + 1, updated_at = now() where id = $1", [id]);

export function score(rs: Pick<Response, "answer" | "prediction">[]): { majority: Side | "split" | "none"; points: number[] } {
  const a = rs.filter((r) => r.answer === "a").length, b = rs.length - a;
  const majority = !rs.length ? "none" : a === b ? "split" : a > b ? "a" : "b";
  return { majority, points: rs.map((r) => (majority === "split" ? 50 : r.prediction === majority ? 100 : 0)) };
}

async function openQuestion(tx: Sql, r: Room, index: number) {
  const left = QUESTIONS.map((_, i) => i).filter((i) => !r.used_questions.includes(i));
  const pool = left.length ? left : QUESTIONS.map((_, i) => i);
  const q = pool[randomInt(pool.length)];
  await tx.query("insert into public.party_rounds (room_id, game_number, round_index, question_id) values ($1,$2,$3,$4)", [r.id, r.game_number, index, q]);
  await tx.query(`update public.party_rooms set phase = 'question', round_index = $2, used_questions = $3::int[],
    phase_ends_at = now() + make_interval(secs => question_seconds) where id = $1`, [r.id, index, [...(left.length ? r.used_questions : []), q]]);
}
async function closeQuestion(tx: Sql, r: Room) {
  const round = (await roundOf(tx, r))!, rs = await answers(tx, round.id), { majority, points } = score(rs);
  for (const [i, x] of rs.entries()) {
    await tx.query("update public.party_responses set points = $3 where round_id = $1 and participant_id = $2", [round.id, x.participant_id, points[i]]);
    await tx.query("update public.party_participants set score = score + $2 where id = $1", [x.participant_id, points[i]]);
  }
  await tx.query("update public.party_rounds set majority = $2 where id = $1", [round.id, majority]);
  await tx.query(`update public.party_rooms set phase = 'reveal', phase_ends_at = now() + interval '${REVEAL_S} seconds' where id = $1`, [r.id]);
}
const advance = (tx: Sql, r: Room) => r.round_index >= r.total_rounds
  ? tx.query("update public.party_rooms set phase = 'final', phase_ends_at = null where id = $1", [r.id]) : openQuestion(tx, r, r.round_index + 1);

/** Hosting passes to whoever has been in the room longest and is still here. */
async function ensureHost(tx: Sql, roomId: string, ps: Participant[]): Promise<boolean> {
  const host = ps.find((p) => p.is_host);
  if (host?.online) return false;
  const heir = ps.find((p) => p.online && !p.is_host);
  if (!heir) return false;
  await tx.query("update public.party_participants set is_host = false where room_id = $1 and is_host", [roomId]);
  await tx.query("update public.party_participants set is_host = true where id = $1", [heir.id]);
  return true;
}
/** Applies whatever the clock, or everyone having answered, makes due. */
async function settle(tx: Sql, code: string): Promise<boolean> {
  const r = await one<Room>(tx, `${ROOM} where code = $1 for update`, [code]);
  if (!r) return false;
  const ps = await people(tx, r.id);
  let changed = await ensureHost(tx, r.id, ps);
  if (r.phase === "question") {
    const active = ps.filter((p) => p.online);
    const done = new Set((await answers(tx, (await roundOf(tx, r))!.id)).map((x) => x.participant_id));
    if (r.due || (active.length > 0 && active.every((p) => done.has(p.id)))) { await closeQuestion(tx, r); changed = true; }
  } else if (r.phase === "reveal" && r.due) { await advance(tx, r); changed = true; }
  if (changed) await bump(tx, r.id);
  return changed;
}

const cleanName = (n: string) => n.replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, 18);

export async function createRoom(db: Database, who: PartyIdentity, name: string, avatar: AvatarConfig, opts: { rounds: number; seconds: number }): Promise<string> {
  const display = cleanName(name);
  if (!display) throw new AppError("name", "Enter a name so people know who to blame.");
  for (let i = 0; ; i++) {
    const code = Array.from({ length: 4 }, () => CODE[randomInt(CODE.length)]).join("");
    const made = await db.transaction(async (tx) => {
      const r = await one<{ id: string }>(tx, "insert into public.party_rooms (code, total_rounds, question_seconds) values ($1,$2,$3) on conflict do nothing returning id", [code, opts.rounds, opts.seconds]);
      if (r) await tx.query("insert into public.party_participants (room_id, identity, profile_id, display_name, avatar, is_host, is_ready) values ($1,$2,$3,$4,$5::jsonb,true,true)",
        [r.id, who.identity, who.profileId, display, JSON.stringify(avatar)]);
      return !!r;
    });
    if (made) return code;
    if (i > 20) throw new AppError("busy", "Every room is booked. Try again.", 503);
  }
}

/** Joining again with the same identity is how reconnection works. */
export async function joinRoom(db: Database, code: string, who: PartyIdentity, name: string, avatar: AvatarConfig) {
  await db.transaction(async (tx) => {
    const r = await one<Room>(tx, `${ROOM} where code = $1 for update`, [code]);
    if (!r || r.phase === "closed") throw new AppError("no_room", "No party with that code. It may have wrapped up.", 404);
    const mine = await one<{ removed: boolean }>(tx, "select removed from public.party_participants where room_id = $1 and identity = $2", [r.id, who.identity]);
    if (mine?.removed) throw new AppError("removed", "The host has removed you from this party.", 403);
    if (mine) { await tx.query("update public.party_participants set last_seen = now() where room_id = $1 and identity = $2", [r.id, who.identity]); return; }
    const ps = await people(tx, r.id), wanted = cleanName(name);
    if (!wanted) throw new AppError("name", "Enter a name so people know who to blame.");
    if (ps.length >= MAX_PLAYERS) throw new AppError("full", "This party is at capacity.", 409);
    let display = wanted;
    for (let n = 2; ps.some((p) => p.display_name.toLowerCase() === display.toLowerCase()); n++) display = `${wanted.slice(0, 15)} ${n}`;
    await tx.query("insert into public.party_participants (room_id, identity, profile_id, display_name, avatar) values ($1,$2,$3,$4,$5::jsonb)", [r.id, who.identity, who.profileId, display, JSON.stringify(avatar)]);
    await bump(tx, r.id);
  });
}

/** Everything one player may know right now. Others' answers are never included. */
export async function partyState(db: Database, code: string, identity: string): Promise<PartyState> {
  const load = async () => {
    const r = await one<Room & { ms_left: number | null }>(db, "select *, coalesce(phase_ends_at <= now(), false) as due, extract(epoch from phase_ends_at - now()) * 1000 as ms_left from public.party_rooms where code = $1", [code]);
    if (!r || r.phase === "closed") throw new AppError("no_room", "This party has ended.", 404);
    const ps = await people(db, r.id), me = ps.find((p) => p.identity === identity);
    if (!me) throw new AppError("not_in_room", "You haven't joined this party.", 403);
    const round = r.phase === "question" || r.phase === "reveal" ? await roundOf(db, r) : null;
    return { r, ps, me, round, rs: round ? await answers(db, round.id) : [] };
  };
  let s = await load();
  if (s.me.stale) await db.query("update public.party_participants set last_seen = now() where id = $1", [s.me.id]);
  const here = s.ps.filter((p) => p.online || p.id === s.me.id), done = new Set(s.rs.map((x) => x.participant_id));
  const hostGone = !here.some((p) => p.is_host);
  if (s.r.due || hostGone || (s.r.phase === "question" && here.every((p) => done.has(p.id)))) {
    await db.transaction((tx) => settle(tx, code));
    s = await load();
  }
  const { r, ps, me, round, rs } = s, mine = rs.find((x) => x.participant_id === me.id), shown = r.phase === "reveal";
  return {
    code: r.code, phase: r.phase, version: r.version, round: r.round_index, totalRounds: r.total_rounds, questionSeconds: r.question_seconds,
    msLeft: r.ms_left === null ? null : Math.max(0, Math.round(Number(r.ms_left))), gameNumber: r.game_number,
    question: round ? QUESTIONS[round.question_id] : null,
    players: ps.map((p) => ({
      id: p.id, name: p.display_name, avatar: p.avatar, host: p.is_host, ready: p.is_ready, online: p.online || p.id === me.id, score: p.score,
      submitted: rs.some((x) => x.participant_id === p.id), gained: shown ? rs.find((x) => x.participant_id === p.id)?.points ?? 0 : null,
    })),
    me: { id: me.id, host: me.is_host, answer: mine?.answer ?? null, prediction: mine?.prediction ?? null },
    reveal: shown && round?.majority ? { a: rs.filter((x) => x.answer === "a").length, b: rs.filter((x) => x.answer === "b").length, majority: round.majority } : null,
  };
}

export type PartyCommand =
  | { do: "ready"; ready: boolean } | { do: "start" } | { do: "next" } | { do: "rematch" } | { do: "leave" } | { do: "end" }
  | { do: "answer"; round: number; answer: Side; prediction: Side } | { do: "kick"; player: string };

export async function partyCommand(db: Database, code: string, identity: string, c: PartyCommand) {
  await db.transaction(async (tx) => {
    const r = await one<Room>(tx, `${ROOM} where code = $1 for update`, [code]);
    if (!r || r.phase === "closed") throw new AppError("no_room", "This party has ended.", 404);
    const ps = await people(tx, r.id), me = ps.find((p) => p.identity === identity);
    if (!me) throw new AppError("not_in_room", "You haven't joined this party.", 403);
    await tx.query("update public.party_participants set last_seen = now() where id = $1", [me.id]);
    const host = () => { if (!me.is_host) throw new AppError("host_only", "Only the host can do that.", 403); };
    const wrong = () => new AppError("phase", "The party has moved on.", 409);
    switch (c.do) {
      case "ready": if (r.phase !== "lobby") throw wrong(); await tx.query("update public.party_participants set is_ready = $2 where id = $1", [me.id, c.ready || me.is_host]); break;
      case "start": {
        host(); if (r.phase !== "lobby") throw wrong();
        const here = ps.filter((p) => p.online || p.id === me.id);
        if (here.length < MIN_PLAYERS) throw new AppError("too_few", "You need at least two people. That's what makes it a party.");
        if (here.some((p) => !p.is_ready && !p.is_host)) throw new AppError("not_ready", "Someone isn't ready yet.");
        await openQuestion(tx, r, 1); break;
      }
      case "answer": {
        if (r.phase !== "question" || r.round_index !== c.round || r.due) throw wrong();
        await tx.query("insert into public.party_responses (round_id, participant_id, answer, prediction) values ($1,$2,$3,$4) on conflict do nothing", [(await roundOf(tx, r))!.id, me.id, c.answer, c.prediction]); break;
      }
      case "next": host(); if (r.phase === "question") await closeQuestion(tx, r); else if (r.phase === "reveal") await advance(tx, r); else throw wrong(); break;
      case "kick": {
        host(); if (c.player === me.id) throw new AppError("self", "You can't remove yourself. Leave instead.");
        await tx.query("update public.party_participants set removed = true, is_host = false where id = $1 and room_id = $2", [c.player, r.id]); break;
      }
      case "rematch":
        host(); if (r.phase !== "final") throw wrong();
        await tx.query("update public.party_rooms set phase='lobby', round_index=0, game_number=game_number+1, phase_ends_at=null where id=$1", [r.id]);
        await tx.query("update public.party_participants set score = 0, is_ready = is_host where room_id = $1", [r.id]); break;
      case "end": host(); await tx.query("update public.party_rooms set phase = 'closed', phase_ends_at = null where id = $1", [r.id]); break;
      case "leave": {
        await tx.query("delete from public.party_participants where id = $1", [me.id]);
        const rest = ps.filter((p) => p.id !== me.id);
        if (!rest.length) await tx.query("update public.party_rooms set phase = 'closed' where id = $1", [r.id]);
        else if (me.is_host) await tx.query("update public.party_participants set is_host = true, is_ready = true where id = $1", [(rest.find((p) => p.online) ?? rest[0]).id]);
      }
    }
    await bump(tx, r.id);
    if (c.do === "answer" || c.do === "leave" || c.do === "kick") await settle(tx, code);
  });
}
