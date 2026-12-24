import { addDays } from "@/lib/dates";
import type { GameId } from "@/games/sdk/types";
import { one, type Sql } from "../db/types";

export interface DayResult { date: string; gameId: GameId; normalized: number }

export const recentResults = (sql: Sql, profileId: string, limit = 5) =>
  sql.query<DayResult>(`select challenge_date as date, game_id as "gameId", normalized from public.scores
    where profile_id = $1 order by challenge_date desc limit $2`, [profileId, limit]);

/** The last seven days ending today, oldest first; null where nothing was filed. */
export async function weekCard(sql: Sql, profileId: string, today: string) {
  const rows = await sql.query<DayResult>(`select challenge_date as date, game_id as "gameId", normalized from public.scores
    where profile_id = $1 and challenge_date > $2::date - 7 and challenge_date <= $2::date`, [profileId, today]);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, score: rows.find((r) => r.date === date)?.normalized ?? null };
  });
}

/** The cheapest thing in the store this player doesn't own yet. */
export const nextUnlock = (sql: Sql, profileId: string) =>
  one<{ id: string; name: string; slot: string; price: number }>(sql,
    `select id, name, slot, price from public.cosmetic_items c where is_active and not requires_premium
       and not exists (select 1 from public.user_inventory i where i.profile_id = $1 and i.item_id = c.id)
     order by (price <= (select pto_balance from public.profiles where id = $1)) , price limit 1`, [profileId]);
