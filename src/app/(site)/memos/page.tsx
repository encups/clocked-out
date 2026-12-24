import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { shortDate } from "@/lib/dates";
import { getProfile, requireProfile } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Internal Memos (notifications)" };

async function markRead() {
  "use server";
  const me = await requireProfile();
  await (await db()).query("update public.memos set read_at = now() where profile_id = $1 and read_at is null", [me.id]);
  revalidatePath("/", "layout");
}
export default async function Memos() {
  const me = await getProfile();
  if (!me) redirect("/sign-in?next=/memos");
  const memos = await (await db()).query<{ id: number; subject: string; body: string; href: string | null; read_at: string | null; created_at: string }>(
    "select * from public.memos where profile_id = $1 order by id desc limit 50", [me.id]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="text-5xl md:text-7xl">Internal Memos</h1>
        {memos.some((m) => !m.read_at) && <form action={markRead}><button className="btn btn-paper btn-sm">Mark all read</button></form>}</div>
      {memos.length ? <ul className="sheet mt-6">{memos.map((m) => (
        <li key={m.id} className={`border-b border-ink/20 px-4 py-3.5 last:border-0 ${m.read_at ? "" : "bg-yellow"}`}>
          <div className="flex justify-between gap-4"><h2 className="font-body text-lg font-bold normal-case leading-snug">{m.href ? <Link href={m.href} className="hover:underline">{m.subject}</Link> : m.subject}</h2><span className="shrink-0">{shortDate(m.created_at.slice(0, 10))}</span></div><p>{m.body}</p></li>
      ))}</ul> : <p className="mt-6 text-lg">No memos. Enjoy it while it lasts.</p>}
    </div>
  );
}
