import type { Metadata } from "next";
import Link from "next/link";
import { CreateForm, JoinForm } from "@/components/company/forms";
import { CompanyLogo } from "@/components/company/logo";
import { getProfile } from "@/server/auth";
import { db } from "@/server/db";
import { myCompanies } from "@/server/domain/companies";

export const metadata: Metadata = { title: "Companies (leagues)" };

export default async function Companies() {
  const me = await getProfile();
  const list = me ? await myCompanies(await db(), me.id) : [];
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:py-10 lg:px-6">
      <h1 className="text-5xl md:text-7xl">Companies</h1>
      <p className="mt-2 max-w-prose text-lg">Private leagues. One opponent a week, best five daily scores out of seven, standings all season.</p>
      {!me && (
        <div className="sheet mt-6 flex flex-wrap items-center justify-between gap-4 bg-yellow p-5">
          <p className="max-w-md text-lg font-semibold">You need an employee file to join or start a company.</p>
          <div className="flex gap-3"><Link href="/hired?next=/companies" className="btn btn-ink">Get hired</Link><Link href="/sign-in?next=/companies" className="btn btn-paper">Sign in</Link></div>
        </div>
      )}
      {list.length > 0 && (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <li key={c.id}><Link href={`/companies/${c.id}`} className="sheet flex items-center gap-4 p-4 hover:bg-yellow">
              <CompanyLogo logo={c.logo} className="size-16" />
              <span className="min-w-0"><span className="block truncate font-display text-3xl uppercase leading-tight">{c.name}</span>
                <span className="block text-base">{c.members} {c.members === 1 ? "employee" : "employees"}. {c.season ?? "No season yet"}.</span></span>
            </Link></li>
          ))}
        </ul>
      )}
      {me && (
        <div className="mt-8 grid items-start gap-6 md:grid-cols-2">
          <section id="join" className="sheet p-5"><h2 className="mb-4 text-3xl">Join with a code</h2><JoinForm /></section>
          <section id="create" className="sheet p-5"><h2 className="mb-4 text-3xl">Start a company</h2><CreateForm /></section>
        </div>
      )}
    </div>
  );
}
