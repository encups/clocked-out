"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "../ui/icons";

const ITEMS: { href: string; label: string; long: string; icon: IconName }[] = [
  { href: "/desk", label: "Desk", long: "Desk", icon: "desk" },
  { href: "/arcade", label: "Arcade", long: "Arcade", icon: "arcade" },
  { href: "/companies", label: "Companies", long: "Companies", icon: "companies" },
  { href: "/party", label: "Party", long: "Party", icon: "party" },
  { href: "/employee", label: "File", long: "Employee File", icon: "file" },
];
const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function DesktopNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden self-end md:block">
      <ul className="flex gap-1">
        {ITEMS.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={isActive(path, i.href) ? "page" : undefined}
              className={`flex h-12 items-center gap-2 px-3 font-cond text-lg font-bold lg:px-4 ${isActive(path, i.href) ? "bg-yellow text-ink [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_100%,0_100%)]" : "text-paper hover:text-yellow"}`}>
              {i.long}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function MobileNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="on-dark fixed inset-x-0 bottom-0 z-40 bg-ink pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5">
        {ITEMS.map((i) => {
          const on = isActive(path, i.href);
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={on ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 border-t-4 font-cond text-sm font-semibold ${on ? "border-yellow text-yellow" : "border-transparent text-paper"}`}>
                <Icon name={i.icon} className="size-6" />{i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
