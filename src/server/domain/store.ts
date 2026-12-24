import type { Slot } from "@/lib/cosmetics";
import { one, type Sql } from "../db/types";
import { AppError } from "../errors";

export interface StoreItem { id: string; slot: Slot; name: string; description: string; price: number; premium: boolean; owned: boolean }
export const catalogue = (sql: Sql, profileId: string | null) => sql.query<StoreItem>(
  `select c.id, c.slot, c.name, c.description, c.price, c.requires_premium as premium, (i.item_id is not null) as owned
   from public.cosmetic_items c left join public.user_inventory i on i.item_id = c.id and i.profile_id = $1
   where c.is_active order by c.slot, c.sort`, [profileId]);

const REFUSED: Record<string, string> = {
  owned: "You already own that.", insufficient: "Not enough PTO. Consider working.",
  unavailable: "That item has been discontinued.", premium: "That one is for executives.",
};
/** One database function call: price check, payment and delivery succeed or fail together. */
export async function buyItem(sql: Sql, profileId: string, item: string) {
  const r = (await one<{ r: string }>(sql, "select public.purchase_item($1,$2) as r", [profileId, item]))!.r;
  if (r !== "ok") throw new AppError(r, REFUSED[r] ?? "The purchase was declined.", 409);
}
export async function equipItem(sql: Sql, profileId: string, item: string) {
  const done = await sql.query(
    `insert into public.equipped_cosmetics (profile_id, slot, item_id)
     select i.profile_id, c.slot, c.id from public.user_inventory i join public.cosmetic_items c on c.id = i.item_id
     where i.profile_id = $1 and i.item_id = $2
     on conflict (profile_id, slot) do update set item_id = excluded.item_id returning 1`, [profileId, item]);
  if (!done.length) throw new AppError("not_owned", "You can only wear what you own.", 409);
}
export const unequipSlot = (sql: Sql, profileId: string, slot: Slot) =>
  sql.query("delete from public.equipped_cosmetics where profile_id = $1 and slot = $2", [profileId, slot]);
