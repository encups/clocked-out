import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { isLocal } from "../env";
import { AppError } from "../errors";
import { ensureProfile, type Profile } from "../domain/profiles";
import { db } from "../db";
import { online } from "../health";
import { localAuth } from "./local";
import { supabaseAuth } from "./supabase";
import type { AuthProvider } from "./types";

export const auth = (): AuthProvider => (isLocal() ? localAuth : supabaseAuth);

const GUEST_COOKIE = "co_guest";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The signed-in employee, or null. Memoised per request. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  if (!(await online())) return null;
  const user = await auth().currentUser();
  return user ? ensureProfile(await db(), user) : null;
});

export async function requireProfile(): Promise<Profile> {
  const p = await getProfile();
  if (!p) throw new AppError("sign_in_required", "Get hired first. It takes under a minute.", 401);
  return p;
}

export async function readGuestId(): Promise<string | null> {
  const v = (await cookies()).get(GUEST_COOKIE)?.value;
  return v && UUID.test(v) ? v : null;
}
/** Only callable where cookies can be written: route handlers and server actions. */
export async function ensureGuestId(): Promise<string> {
  const existing = await readGuestId();
  if (existing) return existing;
  const id = randomUUID();
  (await cookies()).set(GUEST_COOKIE, id, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 86400, secure: !isLocal(),
  });
  return id;
}

export type Identity = { profileId: string; guestId: null } | { profileId: null; guestId: string };
export async function resolveIdentity(): Promise<Identity> {
  const p = await getProfile();
  return p ? { profileId: p.id, guestId: null } : { profileId: null, guestId: await ensureGuestId() };
}
