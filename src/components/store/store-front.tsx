"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { SLOTS, SLOT_LABEL, type Slot } from "@/lib/cosmetics";
import { storeAction } from "@/server/actions/store";
import type { StoreItem } from "@/server/domain/store";
import { EmployeeCard, type CardData } from "../card/employee-card";

/** Pick anything to try it on the badge; the badge always shows what you'd get. */
export function StoreFront({ items, card, balance, signedIn }: { items: StoreItem[]; card: CardData; balance: number; signedIn: boolean }) {
  const [slot, setSlot] = useState<Slot>("background");
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, go] = useTransition();
  const item = items.find((i) => i.id === picked) ?? null;
  const worn = (i: StoreItem) => card.equipped[i.slot] === i.id;
  const preview = item ? { ...card, equipped: { ...card.equipped, [item.slot]: item.id } } : card;
  const act = (body: object, done: string) => go(async () => {
    const r = await storeAction(body);
    setNote(r.ok ? { text: done } : { text: r.error, bad: true });
  });
  return (
    <div className="mt-6 grid items-start gap-6 md:grid-cols-[18rem_1fr] md:gap-10">
      <div className="md:sticky md:top-24">
        <EmployeeCard data={preview} className="mx-auto w-44 md:w-full" />
        <div className="sheet mt-4 min-h-36 p-4" aria-live="polite">
          {!item ? <p>Pick an item to try it on. Previewing is free.</p> : (
            <>
              <div className="flex justify-between gap-3"><h2 className="text-2xl">{item.name}</h2><span className="shrink-0 font-display text-xl">{item.owned ? "Owned" : `${item.price} PTO`}</span></div>
              <p>{item.description}</p>
              <div className="mt-3">
                {!signedIn ? <Link href="/hired?next=/store" className="btn btn-yellow btn-sm w-full">Get hired to earn PTO</Link>
                  : item.owned ? (worn(item)
                    ? <button type="button" className="btn btn-paper btn-sm w-full" disabled={busy} onClick={() => act({ do: "unequip", slot: item.slot }, "Taken off.")}>Unequip</button>
                    : <button type="button" className="btn btn-yellow btn-sm w-full" disabled={busy} onClick={() => act({ do: "equip", item: item.id }, "Equipped.")}>Equip</button>)
                    : balance >= item.price
                      ? <button type="button" className="btn btn-yellow btn-sm w-full" disabled={busy} onClick={() => act({ do: "buy", item: item.id }, "Yours. Equip it whenever you like.")}>Buy for {item.price} PTO</button>
                      : <p className="font-semibold">You need {item.price - balance} more PTO.</p>}
              </div>
            </>
          )}
          {note && <p role={note.bad ? "alert" : "status"} className={`mt-2 font-semibold ${note.bad ? "text-red-deep" : "text-green-deep"}`}>{note.text}</p>}
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Item type">
          {SLOTS.map((s) => <button key={s} type="button" aria-pressed={slot === s} onClick={() => setSlot(s)} className={`min-h-11 rounded-[3px] border-2 border-ink px-3 font-cond text-lg font-bold ${slot === s ? "bg-ink text-paper" : "bg-sheet hover:bg-manila"}`}>{SLOT_LABEL[s]}</button>)}
        </div>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.filter((i) => i.slot === slot).map((i) => (
            <li key={i.id}>
              <button type="button" aria-pressed={picked === i.id} onClick={() => { setPicked(i.id); setNote(null); }}
                className={`h-full w-full rounded-[3px] border-2 border-ink p-2.5 text-left ${picked === i.id ? "bg-yellow" : "bg-sheet hover:bg-manila"}`}>
                <EmployeeCard data={{ ...card, equipped: { [i.slot]: i.id } }} className="pointer-events-none w-full" />
                <span className="mt-2 block font-semibold leading-tight">{i.name}</span>
                <span className="font-display text-lg">{worn(i) ? "Equipped" : i.owned ? "Owned" : `${i.price} PTO`}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
