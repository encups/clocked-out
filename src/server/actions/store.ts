"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SLOTS } from "@/lib/cosmetics";
import { requireProfile } from "../auth";
import { db } from "../db";
import { buyItem, equipItem, unequipSlot } from "../domain/store";
import { AppError } from "../errors";

export async function storeAction(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const me = await requireProfile(), database = await db();
    const i = z.discriminatedUnion("do", [
      z.object({ do: z.enum(["buy", "equip"]), item: z.string().max(40) }), z.object({ do: z.literal("unequip"), slot: z.enum(SLOTS) }),
    ]).parse(input);
    if (i.do === "unequip") await unequipSlot(database, me.id, i.slot);
    else if (i.do === "buy") await buyItem(database, me.id, i.item);
    else await equipItem(database, me.id, i.item);
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
