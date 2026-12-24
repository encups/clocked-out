import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { utcDate } from "@/lib/dates";
import { errorResponse } from "@/server/api";
import { db } from "@/server/db";
import { finalizeAll } from "@/server/domain/companies";
import { todaysChallenge } from "@/server/today";

/** Closes finished weeks and writes today's challenge. Everything here also happens lazily. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET, given = req.headers.get("authorization") ?? "", want = `Bearer ${secret}`;
  if (!secret || given.length !== want.length || !timingSafeEqual(Buffer.from(given), Buffer.from(want))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const database = await db();
    await todaysChallenge();
    const companies = await finalizeAll(database, utcDate());
    await database.query("delete from public.party_rooms where updated_at < now() - interval '1 day'");
    return NextResponse.json({ ok: true, companies });
  } catch (e) { return errorResponse(e); }
}
