import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { signUpAction } from "@/server/actions/auth";
import { getProfile } from "@/server/auth";

export const metadata: Metadata = { title: "Get Hired (create account)" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const { next: raw } = await searchParams;
  const next = raw ? safeNext(raw, "/desk") : undefined;
  if (await getProfile()) redirect(next ?? "/desk");
  return (
    <div className="mx-auto grid max-w-4xl gap-6 px-4 py-8 md:grid-cols-2 md:items-center md:gap-12 md:py-16">
      <div>
        <h1 className="text-6xl md:text-8xl">Get hired</h1>
        <p className="mt-4 max-w-sm text-lg">Create an account and your scores start counting. No résumé, no references, no benefits.</p>
      </div>
      <AuthForm kind="up" action={signUpAction} next={next} />
    </div>
  );
}
