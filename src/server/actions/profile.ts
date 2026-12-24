"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AvatarSchema } from "@/lib/avatar";
import { requireProfile } from "../auth";
import { db } from "../db";
import { USERNAME, updateProfile } from "../domain/profiles";
import { AppError } from "../errors";

const Input = z.object({
  username: z.string().trim().regex(USERNAME, "Usernames are 3 to 18 letters, numbers or underscores."),
  jobTitle: z.string().trim().min(1, "Everyone needs a job title.").max(32, "Keep the job title under 32 characters."),
  avatar: AvatarSchema,
});

export async function saveProfileAction(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const me = await requireProfile();
    await updateProfile(await db(), me.id, parsed.data);
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
