import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CompanyLogo } from "@/components/company/logo";
import { joinCompanyAction } from "@/server/actions/companies";
import { getProfile } from "@/server/auth";
import { db } from "@/server/db";
import { companyByCode } from "@/server/domain/companies";

export const metadata: Metadata = { title: "Company invitation", robots: { index: false } };

export default async function Join({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ error?: string }> }) {
  const { code } = await params, { error } = await searchParams;
  const me = await getProfile(), c = await companyByCode(await db(), code);
  if (!c) return (
    <div className="mx-auto max-w-xl px-4 py-14"><h1 className="text-6xl">Offer rescinded.</h1><p className="mt-4 text-lg">This invite link is no longer valid. Ask for a new one.</p><Link href="/companies" className="btn btn-yellow mt-6">Go to Companies</Link></div>
  );
  async function accept(form: FormData) {
    "use server";
    const out = await joinCompanyAction({}, form);
    redirect(`/join/${code}?error=${encodeURIComponent(out.error ?? "Try again.")}`);
  }
  const next = encodeURIComponent(`/join/${c.invite_code}`);
  return (
    <div className="mx-auto max-w-xl px-4 py-8 md:py-16">
      <div className="sheet p-6 md:p-8">
        <p className="font-semibold">Offer of employment</p>
        <div className="mt-3 flex items-center gap-4"><CompanyLogo logo={c.logo} className="size-20" /><h1 className="min-w-0 break-words text-4xl md:text-6xl">{c.name}</h1></div>
        <p className="mt-4 text-lg">{c.members} {c.members === 1 ? "person already works" : "people already work"} here. Play one short game a day and face one of them each week.</p>
        {error && <p role="alert" className="mt-4 font-semibold text-red-deep">{error}</p>}
        {me ? <form action={accept} className="mt-6"><input type="hidden" name="code" value={c.invite_code} /><button className="btn btn-yellow w-full">Accept and join</button></form>
          : <div className="mt-6 grid gap-3 sm:grid-cols-2"><Link href={`/hired?next=${next}`} className="btn btn-yellow">Get hired</Link><Link href={`/sign-in?next=${next}`} className="btn btn-paper">Sign in</Link></div>}
      </div>
    </div>
  );
}
