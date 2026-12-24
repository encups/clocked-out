import "server-only";
import type { CardData } from "@/components/card/employee-card";
import { readAvatar } from "@/lib/avatar";
import { addDays, utcDate } from "@/lib/dates";
import { levelForXp, liveStreak } from "@/lib/progression";
import type { Equipped } from "@/lib/cosmetics";
import { db } from "./db";
import { employeeRecord, equippedFor, type Profile } from "./domain/profiles";

export async function cardFor(p: Profile): Promise<{ card: CardData; record: Awaited<ReturnType<typeof employeeRecord>> }> {
  const database = await db();
  const [record, equipped] = [await employeeRecord(database, p.id), await equippedFor(database, p.id)];
  const today = utcDate();
  return {
    record,
    card: {
      username: p.username, employeeNumber: p.employee_number, jobTitle: p.job_title, avatar: readAvatar(p.avatar),
      level: levelForXp(p.xp), ratings: record.ratings, wins: record.wins, losses: record.losses,
      championships: record.championships, equipped: equipped as Equipped,
      streak: liveStreak(p.streak_current, p.streak_last_date, today, addDays(today, -1)),
    },
  };
}
