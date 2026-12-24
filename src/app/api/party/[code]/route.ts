import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, jsonRoute } from "@/server/api";
import { getProfile, readGuestId } from "@/server/auth";
import { db } from "@/server/db";
import { partyCommand, partyState } from "@/server/domain/party";
import { AppError } from "@/server/errors";
import { pingRoom } from "@/server/realtime";

const side = z.enum(["a", "b"]);
const Command = z.discriminatedUnion("do", [
  z.object({ do: z.literal("ready"), ready: z.boolean() }), z.object({ do: z.literal("start") }), z.object({ do: z.literal("next") }),
  z.object({ do: z.literal("rematch") }), z.object({ do: z.literal("leave") }), z.object({ do: z.literal("end") }),
  z.object({ do: z.literal("answer"), round: z.number().int(), answer: side, prediction: side }), z.object({ do: z.literal("kick"), player: z.uuid() }),
]);
async function identity() {
  const id = (await getProfile())?.id ?? (await readGuestId());
  if (!id) throw new AppError("not_in_room", "You haven't joined this party.", 403);
  return id;
}
export async function GET(_: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await ctx.params;
    return NextResponse.json(await partyState(await db(), code.toUpperCase(), await identity()), { headers: { "cache-control": "no-store" } });
  } catch (e) { return errorResponse(e); }
}
export const POST = jsonRoute<{ code: string }>(async (raw, params) => {
  const p = Command.safeParse(raw), code = params.code.toUpperCase();
  if (!p.success) throw new AppError("malformed", "Unrecognized request.", 422);
  const who = await identity(), database = await db();
  await partyCommand(database, code, who, p.data);
  await pingRoom(code);
  return p.data.do === "leave" || p.data.do === "end" ? { left: true } : partyState(database, code, who);
});
