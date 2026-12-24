import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { readGuestId } from "@/server/auth";
import { supabaseServer } from "@/server/auth/supabase";
import { db } from "@/server/db";
import { claimGuestScore } from "@/server/domain/attempts";
import { ensureProfile } from "@/server/domain/profiles";
import { isLocal } from "@/server/env";
import { todaysChallenge } from "@/server/today";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "magiclink", "invite", "recovery", "email_change"];

/**
 * Email confirmation landing point (Supabase only). A `code` means Supabase has already
 * confirmed the address, but it can only be swapped for a session in the browser that
 * signed up. Mail apps often open another one, so that case is normal: ask for a sign-in.
 */
export async function GET(req: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin));
  const q = req.nextUrl.searchParams, code = q.get("code"), hash = q.get("token_hash"), type = OTP_TYPES.find((t) => t === q.get("type"));
  if (isLocal()) return to("/sign-in");
  if (!code && !(hash && type)) return to(q.has("error") || q.has("error_code") ? "/sign-in?problem=expired" : "/sign-in");

  const client = (await supabaseServer()).auth;
  const { data, error } = code ? await client.exchangeCodeForSession(code) : await client.verifyOtp({ token_hash: hash!, type: type! });
  if (error || !data.user) {
    console.warn("confirmation link did not start a session:", error?.name, error?.code);
    return to(`/sign-in?problem=${code ? "confirmed" : "expired"}`);
  }
  try {
    const database = await db(), username = data.user.user_metadata?.username;
    const profile = await ensureProfile(database, {
      id: data.user.id, email: data.user.email ?? "", requestedUsername: typeof username === "string" ? username : undefined,
    });
    const guestId = await readGuestId();
    if (guestId) await claimGuestScore(database, await todaysChallenge(), profile.id, guestId);
  } catch (e) { console.error("onboarding after confirmation failed", e); } // they are signed in; the Desk retries
  return to("/desk?welcome=1");
}
