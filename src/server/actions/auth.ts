"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, getProfile, readGuestId } from "../auth";
import { db } from "../db";
import { claimGuestScore } from "../domain/attempts";
import { USERNAME, ensureProfile, usernameTaken } from "../domain/profiles";
import { AppError } from "../errors";
import { todaysChallenge } from "../today";
import { safeNext } from "@/lib/safe-next";

export interface FormState { error?: string; field?: string; notice?: string; values?: Record<string, string> }

const SignUp = z.object({
  username: z.string().trim().regex(USERNAME, "Use 3 to 18 letters, numbers or underscores."),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters.").max(200),
});

async function onboard(user: { id: string; email: string; requestedUsername?: string }) {
  const database = await db();
  const profile = await ensureProfile(database, user);
  const guestId = await readGuestId();
  if (guestId) await claimGuestScore(database, await todaysChallenge(), profile.id, guestId);
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const values = { username: String(form.get("username") ?? ""), email: String(form.get("email") ?? "") };
  const parsed = SignUp.safeParse({ ...values, password: form.get("password") });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.message, field: String(issue.path[0]), values };
  }
  const { username, email, password } = parsed.data;
  try {
    if (await usernameTaken(await db(), username)) {
      return { error: "Someone already answers to that name.", field: "username", values };
    }
    const out = await auth().signUp(email, password, username);
    if (out.status === "confirm_email") {
      return { notice: `We sent a confirmation link to ${email}. If it opens in another app, that's fine: come back here and sign in.` };
    }
    await onboard(out.user);
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, field: e.code === "email_taken" ? "email" : undefined, values };
    throw e;
  }
  redirect(safeNext(form.get("next"), "/desk?welcome=1"));
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  try {
    await onboard(await auth().signIn(email, String(form.get("password") ?? "")));
  } catch (e) {
    if (e instanceof AppError) return { error: e.message, values: { email } };
    throw e;
  }
  redirect(safeNext(form.get("next"), "/desk"));
}

export async function signOutAction() {
  if (await getProfile()) await auth().signOut();
  redirect("/");
}
