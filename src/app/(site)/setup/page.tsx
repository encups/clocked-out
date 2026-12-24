import type { Metadata } from "next";
import Link from "next/link";
import { missing, problem, type Problem } from "@/server/health";

export const metadata: Metadata = { title: "Opening soon", robots: { index: false } };
export const dynamic = "force-dynamic";

const FIX: Record<Exclude<Problem, "settings">, string> = {
  password: "The database refused the password. In Supabase, reset it under Database settings, then update the database address in Vercel.",
  unreachable: "The database didn't answer. Use Supabase's transaction pooler address (port 6543), and check the project isn't paused.",
  tables: "Connected, but the tables aren't there yet. Redeploy in Vercel: they are created during a production deployment.",
  unknown: "The database answered with something unexpected. The details are in Vercel, under Logs.",
};
/** Shown in place of anything that needs a database until there is one. Names steps, never values. */
export default async function Setup() {
  const p = await problem(), gone = missing();
  const steps = p === "settings"
    ? [
        { ok: !gone.supabase, name: "Supabase connected", fix: "In Vercel, open this project's Storage tab, choose Supabase, and connect it. That fills in every setting." },
        { ok: !gone.database, name: "Database address", fix: "Added by the same step. If you set things by hand, it is DATABASE_URL." },
        { ok: false, name: "Redeployed since", fix: "Settings only apply to new deployments. The tables are created during the next one." },
      ]
    : [{ ok: true, name: "Settings added", fix: "" }, { ok: !p, name: "Database working", fix: p ? FIX[p] : "" }];
  return (
    <div className="mx-auto grid max-w-5xl items-start gap-8 px-4 py-8 md:grid-cols-2 md:gap-12 md:py-16 lg:px-6">
      <div>
        <h1 className="text-6xl md:text-8xl">{p ? "Still moving in." : "Open for business."}</h1>
        <p className="mt-4 max-w-md text-lg">{p
          ? "Accounts, companies and parties aren't open yet. All five games are, for practice, and your best scores are kept on this device."
          : "Everything is connected."}</p>
        <Link href={p ? "/arcade" : "/"} className="btn btn-yellow mt-6">{p ? "Play the games" : "Go to the front page"}</Link>
      </div>
      <section className="sheet p-5 md:p-6">
        <h2 className="text-3xl">If this is your site</h2>
        <ol className="mt-4">
          {steps.map((s) => (
            <li key={s.name} className="grid grid-cols-[4.5rem_1fr] gap-3 border-t border-ink/25 py-3">
              <span className={`font-cond text-lg font-bold ${s.ok ? "text-green-deep" : "text-red-deep"}`}>{s.ok ? "Done" : "To do"}</span>
              <span><b className="font-semibold">{s.name}</b>{!s.ok && <span className="block">{s.fix}</span>}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
