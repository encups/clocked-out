import { NextResponse, type NextRequest } from "next/server";
import { readGuestId } from "@/server/auth";
import { supabaseServer } from "@/server/auth/supabase";
import { db } from "@/server/db";
import { claimGuestScore } from "@/server/domain/attempts";
import { ensureProfile } from "@/server/domain/profiles";
import { isLocal } from "@/server/env";
import { todaysChallenge } from "@/server/today";

/** Email confirmation landing point (Supabase only). */
export async function GET(req: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin));
  const code = req.nextUrl.searchParams.get("code");
  if (isLocal() || !code) return to("/sign-in");
  const { data, error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
  if (error || !data.user) return to("/sign-in?problem=link");
  const database = await db();
  const username = data.user.user_metadata?.username;
  const profile = await ensureProfile(database, {
    id: data.user.id, email: data.user.email ?? "", requestedUsername: typeof username === "string" ? username : undefined,
  });
  const guestId = await readGuestId();
  if (guestId) await claimGuestScore(database, await todaysChallenge(), profile.id, guestId);
  return to("/desk?welcome=1");
}
