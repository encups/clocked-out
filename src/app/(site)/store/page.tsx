import type { Metadata } from "next";
import Link from "next/link";
import { StoreFront } from "@/components/store/store-front";
import { DEFAULT_AVATAR } from "@/lib/avatar";
import { shortDate } from "@/lib/dates";
import { getProfile } from "@/server/auth";
import { cardFor } from "@/server/card-data";
import { db } from "@/server/db";
import { catalogue } from "@/server/domain/store";

export const metadata: Metadata = { title: "Company Store" };
const REASON: Record<string, string> = { daily: "Daily Assignment", matchup_win: "Weekly win", level_up: "Promotion", streak_7: "Seven-day streak", purchase: "Purchase", adjustment: "Adjustment" };

export default async function Store() {
  const me = await getProfile(), database = await db();
  const items = await catalogue(database, me?.id ?? null);
  const card = me ? (await cardFor(me)).card : { username: "Your_Name", employeeNumber: null, jobTitle: "Window Shopper", avatar: DEFAULT_AVATAR, level: 1, ratings: null, wins: 0, losses: 0, championships: 0, streak: 0, equipped: {} };
  const ledger = me ? await database.query<{ id: number; amount: number; reason: string; reference: string; created_at: string }>(
    "select id, amount, reason, reference, created_at from public.currency_transactions where profile_id = $1 order by id desc limit 12", [me.id]) : [];
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="text-5xl md:text-7xl">Company Store</h1>
        {me && <p><span className="font-display text-5xl leading-none">{me.pto_balance}</span> <span className="font-semibold">PTO to spend</span></p>}</div>
      <p className="mt-2 max-w-prose text-lg">Looks only. PTO is earned by playing, can&apos;t be cashed out, and never improves a rating.</p>
      <StoreFront items={items} card={card} balance={me?.pto_balance ?? 0} signedIn={!!me} />
      {ledger.length > 0 && <section className="mt-12 max-w-xl"><h2 className="text-3xl">PTO statement</h2><ul className="sheet mt-3 px-4">{ledger.map((l) => <li key={l.id} className="flex justify-between border-b border-ink/20 py-2 last:border-0"><span>{l.reason === "purchase" ? items.find((i) => i.id === l.reference)?.name ?? "Purchase" : REASON[l.reason]} <span className="text-muted">{shortDate(l.created_at.slice(0, 10))}</span></span><span className="font-type">{l.amount > 0 ? "+" : ""}{l.amount}</span></li>)}</ul></section>}
      <p className="mt-10"><Link href="/benefits" className="link">About Executive Benefits (premium)</Link></p>
    </div>
  );
}
