import { z } from "zod";
import { AvatarSchema, randomAvatar, readAvatar } from "@/lib/avatar";
import { jsonRoute } from "@/server/api";
import { getProfile, resolveIdentity } from "@/server/auth";
import { db } from "@/server/db";
import { createRoom, joinRoom } from "@/server/domain/party";
import { AppError } from "@/server/errors";
import { pingRoom } from "@/server/realtime";

const Body = z.discriminatedUnion("do", [
  z.object({ do: z.literal("create"), name: z.string().max(60), rounds: z.number().int().min(3).max(15), seconds: z.number().int().min(10).max(60), avatar: AvatarSchema.optional() }),
  z.object({ do: z.literal("join"), name: z.string().max(60), code: z.string().max(12), avatar: AvatarSchema.optional() }),
]);
export const POST = jsonRoute(async (raw) => {
  const p = Body.safeParse(raw);
  if (!p.success) throw new AppError("malformed", "That form wasn't filled out correctly.", 422);
  const b = p.data, who = await resolveIdentity(), me = await getProfile(), database = await db();
  const id = { identity: (who.profileId ?? who.guestId)!, profileId: who.profileId };
  const name = me?.username ?? b.name, avatar = me ? readAvatar(me.avatar) : b.avatar ?? randomAvatar();
  if (b.do === "create") return { code: await createRoom(database, id, name, avatar, b) };
  const code = b.code.trim().toUpperCase();
  await joinRoom(database, code, id, name, avatar);
  await pingRoom(code);
  return { code };
});
