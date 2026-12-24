import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { signInAction } from "@/server/actions/auth";
import { getProfile } from "@/server/auth";

export const metadata: Metadata = { title: "Sign In" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const { next: raw, problem } = await searchParams;
  const next = raw ? safeNext(raw, "/desk") : undefined;
  if (await getProfile()) redirect(next ?? "/desk");
  return (
    <div className="mx-auto grid max-w-4xl gap-6 px-4 py-8 md:grid-cols-2 md:items-center md:gap-12 md:py-16">
      <div>
        <h1 className="text-6xl md:text-8xl">Welcome back</h1>
        <p className="mt-4 max-w-sm text-lg">Your absence was noted.</p>
      </div>
      <AuthForm kind="in" action={signInAction} next={next} notice={problem === "confirmed" ? "Your email is confirmed. Sign in to start work." : undefined}
        problem={problem === "expired" ? "That link has expired or was already used. Sign in below. If your email still needs confirming, we'll send a new link." : undefined} />
    </div>
  );
}
