import Link from "next/link";
import { ClockIcon, Wordmark } from "@/components/brand/wordmark";
import { DesktopNav, MobileNav } from "@/components/nav/nav-links";
import { Icon } from "@/components/ui/icons";
import { getProfile } from "@/server/auth";
import { db, one } from "@/server/db";
import { isLocal } from "@/server/env";
import { online } from "@/server/health";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [profile, open] = [await getProfile(), await online()];
  const unread = profile
    ? (await one<{ n: number }>(await db(), "select count(*) as n from public.memos where profile_id = $1 and read_at is null", [profile.id]))!.n
    : 0;
  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <a href="#main" className="sr-only z-50 bg-yellow p-3 font-bold focus:not-sr-only focus:absolute">Skip to content</a>
      <header className="on-dark sticky top-0 z-30 bg-ink pt-[env(safe-area-inset-top)] text-paper">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16 lg:px-6">
          <Link href={profile ? "/desk" : "/"} aria-label="Clocked Out home" className="flex items-center gap-2.5">
            <ClockIcon className="size-9" />
            <Wordmark className="hidden h-6 min-[430px]:block md:hidden lg:block" title="" />
          </Link>
          <div className="mx-auto"><DesktopNav /></div>
          <div className="flex items-center gap-1">
            {profile ? (
              <>
                <Link href="/store" className="flex h-11 items-center gap-2 px-2 font-display text-lg text-yellow" aria-label={`Company Store. Balance: ${profile.pto_balance} PTO`}>
                  <Icon name="pto" /><span data-testid="pto-balance">{profile.pto_balance}</span><span className="font-cond text-sm font-bold">PTO</span>
                </Link>
                <Link href="/store" className="hidden size-11 place-items-center hover:text-yellow min-[380px]:grid" aria-label="Company Store"><Icon name="store" /></Link>
                <Link href="/memos" className="relative grid size-11 place-items-center hover:text-yellow" aria-label={`Internal Memos (notifications), ${unread} unread`}>
                  <Icon name="memo" />
                  {unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 font-cond text-sm font-bold leading-none text-ink">{Math.min(unread, 99)}</span>}
                </Link>
              </>
            ) : !open ? <Link href="/setup" className="grid h-11 place-items-center px-2 font-cond text-lg font-bold hover:text-yellow">Preview</Link> : (
              <>
                <Link href="/store" className="grid size-11 place-items-center hover:text-yellow" aria-label="Company Store"><Icon name="store" /></Link>
                <Link href="/sign-in" className="grid h-11 place-items-center px-2 font-cond text-lg font-bold hover:text-yellow">Sign in</Link>
                <Link href="/hired" className="grid h-9 place-items-center rounded-[4px] bg-yellow px-3 font-display text-base uppercase text-ink">Get hired</Link>
              </>
            )}
          </div>
        </div>
      </header>
      {!open && (
        <p className="border-b-2 border-ink bg-sheet px-4 py-1.5 text-center text-base">
          Preview: practice games only for now. <Link href="/setup" className="link">Details</Link>
        </p>
      )}
      {isLocal() && (
        <p className="border-b-2 border-ink bg-blue px-4 py-1 text-center font-cond text-sm font-semibold text-white" data-testid="local-banner">
          Local development mode. Data is stored on this computer only.
        </p>
      )}
      <main id="main" className="flex-1">{children}</main>
      <MobileNav />
    </div>
  );
}
