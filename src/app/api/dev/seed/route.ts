import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { addDays, utcDate } from "@/lib/dates";
import { errorResponse } from "@/server/api";
import { getProfile } from "@/server/auth";
import { db, one } from "@/server/db";
import { createCompany, joinCompany, startSeason, type Company } from "@/server/domain/companies";
import { gameForDate } from "@/server/domain/daily";
import { ensureProfile } from "@/server/domain/profiles";
import { settleRankedScore } from "@/server/domain/rewards";
import { isLocal } from "@/server/env";

const NAMES = ["demo_priya", "demo_marcus", "demo_lena", "demo_otis", "demo_june"];

/**
 * Development seed data: `npm run db:seed` while the dev server runs. Exists only
 * in local mode, which can't be enabled on Vercel. Everything is named "demo".
 * Called with a session cookie, it also gives that employee 500 PTO to spend.
 */
export async function POST() {
  if (!isLocal()) return new NextResponse(null, { status: 404 });
  try {
    const database = await db(), today = utcDate(), me = await getProfile();
    if (me) await database.query("select public.award_pto($1, 500, 'adjustment', 'dev-seed')", [me.id]);
    if (await one(database, "select 1 from public.profiles where username = $1", [NAMES[0]])) return NextResponse.json({ message: "Already seeded." });
    const people = [];
    for (const name of NAMES) {
      const id = randomUUID();
      // No usable password: these accounts exist to be played against.
      await database.query("insert into auth.users (id, email, encrypted_password) values ($1,$2,$3)", [id, `${name}@example.test`, `${"0".repeat(32)}:${"0".repeat(128)}`]);
      people.push(await ensureProfile(database, { id, email: "", requestedUsername: name }));
    }
    for (let back = 9; back >= 1; back--) {
      const date = addDays(today, -back), game = gameForDate(date);
      await database.query("insert into public.daily_challenges (challenge_date, game_id, seed) values ($1,$2,'seeded') on conflict do nothing", [date, game]);
      const ch = (await one<{ id: string; game_id: string }>(database, "select id, game_id from public.daily_challenges where challenge_date = $1", [date]))!;
      for (const [i, p] of people.entries()) {
        const n = 38 + ((back * 17 + i * 23) % 58);
        if ((back + i * 3) % 7 === 0) continue; // a day off
        await database.transaction(async (tx) => {
          const a = (await one<{ id: string }>(tx, "insert into public.game_attempts (challenge_id, game_id, profile_id, status, submitted_at) values ($1,$2,$3,'scored',now()) returning id", [ch.id, ch.game_id, p.id]))!;
          await tx.query("insert into public.scores (attempt_id, game_id, challenge_date, profile_id, raw_score, normalized, duration_ms) values ($1,$2,$3,$4,$5,$6,45000)", [a.id, ch.game_id, date, p.id, n, n]);
          await settleRankedScore(tx, p.id, { date, normalized: n, durationMs: 45_000 });
        });
      }
    }
    const company = await createCompany(database, people[0].id, { name: "Demo Holdings", logo: { mark: 0, color: 3 } });
    const { invite_code } = (await one<Company>(database, "select * from public.companies where id = $1", [company]))!;
    for (const p of people.slice(1)) await joinCompany(database, p.id, invite_code);
    await startSeason(database, people[0].id, company, 1, addDays(today, -8));
    return NextResponse.json({ message: `Seeded ${NAMES.length} demo coworkers and "Demo Holdings". Join it with code ${invite_code}.` });
  } catch (e) { return errorResponse(e); }
}
