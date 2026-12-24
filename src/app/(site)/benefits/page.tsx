import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, getProfile, requireProfile } from "@/server/auth";
import { billingOpen, checkoutUrl } from "@/server/billing";
import { db } from "@/server/db";
import { entitlementFor, isExecutive } from "@/server/domain/entitlements";

export const metadata: Metadata = { title: "Executive Benefits (premium)" };

async function enroll() {
  "use server";
  const me = await requireProfile();
  if (!billingOpen()) redirect("/benefits");
  const current = await entitlementFor(await db(), me.id);
  if (isExecutive(current)) redirect("/benefits");
  redirect(await checkoutUrl(me, (await auth().currentUser())!.email, current?.stripe_customer_id ?? null));
}
export default async function Benefits({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const me = await getProfile(), open = billingOpen(), exec = me && isExecutive(await entitlementFor(await db(), me.id));
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:py-14">
      <h1 className="text-5xl md:text-7xl">Executive Benefits</h1>
      <div className="sheet mt-6 p-6 md:p-8">
        {exec ? <><span className="stamp text-green-deep">Active</span><p className="mt-4 text-lg">You are an executive. Nobody is sure what changed.</p></>
          : (await searchParams).status === "processing" ? <p className="text-lg" role="status">Your enrollment is being processed. This page updates once the payment is confirmed.</p>
          : open ? <><p className="text-lg">Executive cosmetics for your badge, billed as a subscription.</p>{me ? <form action={enroll}><button className="btn btn-yellow mt-5">Enroll</button></form> : <Link href="/hired?next=/benefits" className="btn btn-yellow mt-5">Get hired first</Link>}</>
          : <><h2 className="text-3xl">Enrollment isn&apos;t open</h2><p className="mt-3 text-lg">There&apos;s nothing to buy yet. Every game, company and party is free, and so is everything in the store if you play enough.</p></>}
        <p className="mt-6 border-t-2 border-ink pt-4">Whatever ends up in here will be cosmetic. Ratings, scores and standings will never be for sale.</p>
      </div>
      <Link href="/store" className="link mt-6 inline-block">Back to the Company Store</Link>
    </div>
  );
}
