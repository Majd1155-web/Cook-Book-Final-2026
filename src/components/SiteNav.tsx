"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { APP_NAME } from "@/lib/config";
import {
  IconBasket,
  IconBook,
  IconBowl,
  IconCalendar,
  IconCart,
  IconHeart,
  IconLogout,
  IconPlus,
  IconSparkle,
} from "./Icons";

const DESKTOP_LINKS = [
  { href: "/recipes", label: "Recipes", icon: IconBook },
  { href: "/diary", label: "Diary", icon: IconBowl },
  { href: "/pantry", label: "Pantry", icon: IconBasket },
  { href: "/ideas", label: "Ideas", icon: IconSparkle },
  { href: "/plan", label: "Plan", icon: IconCalendar },
  { href: "/shopping", label: "Shopping", icon: IconCart },
  { href: "/health", label: "Health", icon: IconHeart },
];

/* The five daily surfaces earn mobile tabs; Shopping + Pantry live one tap
   away (Home quick links, Plan page, desktop nav). */
const MOBILE_LINKS = [
  { href: "/diary", label: "Diary", icon: IconBowl },
  { href: "/recipes", label: "Recipes", icon: IconBook },
  { href: "/ideas", label: "Ideas", icon: IconSparkle },
  { href: "/plan", label: "Plan", icon: IconCalendar },
  { href: "/health", label: "Health", icon: IconHeart },
];

const AUTH_ROUTES = ["/login", "/signup"];

export default function SiteNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  // Auth screens stand alone — no chrome until you're in.
  if (AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"))) {
    return null;
  }
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const [first, ...rest] = APP_NAME.split("&");
  const wordmark =
    rest.length > 0 ? (
      <>
        {first.trim()} <span className="italic text-terracotta">&amp;</span> {rest.join("&").trim()}
      </>
    ) : (
      APP_NAME
    );

  return (
    <>
      {/* top bar */}
      <header className="sticky top-0 z-40 border-b border-line-soft bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-page items-center gap-6 px-4 sm:px-8">
          <Link
            href="/"
            className="font-display text-[22px] font-semibold tracking-tight text-ink transition-opacity hover:opacity-75"
          >
            {wordmark}
          </Link>

          <nav data-tour="nav" className="hidden items-center gap-1 md:flex">
            {DESKTOP_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  isActive(href)
                    ? "bg-terracotta-wash text-terracotta-deep"
                    : "text-ink-soft hover:bg-paper-deep hover:text-ink"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2.5">
            <Link href="/recipes/new" className="btn-primary !px-4 !py-2">
              <IconPlus size={16} />
              <span className="hidden sm:inline">New recipe</span>
            </Link>
            <Link
              href="/household"
              className="flex h-9 w-9 select-none items-center justify-center rounded-full bg-olive text-sm font-semibold text-cream transition-transform hover:scale-105"
              title={`${userName} — household settings`}
            >
              {userName.slice(0, 1).toUpperCase()}
            </Link>
            <button
              className="btn-icon"
              title="Sign out"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <IconLogout size={17} />
            </button>
          </div>
        </div>
      </header>

      {/* mobile bottom tab bar */}
      <nav data-tour="nav" className="fixed inset-x-0 bottom-0 z-40 border-t border-line-soft bg-cream/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-around">
          {MOBILE_LINKS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            const isIdeas = href === "/ideas";
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-1 flex-col items-center gap-1 pb-2 pt-2.5 text-[10px] font-medium transition-colors ${
                  active ? "text-terracotta-deep" : "text-ink-faint"
                }`}
              >
                {isIdeas ? (
                  <span
                    className={`-mt-5 mb-0.5 flex h-12 w-12 items-center justify-center rounded-full border-4 border-cream shadow-lift transition-transform active:scale-90 ${
                      active ? "bg-terracotta-deep text-cream" : "bg-terracotta text-cream"
                    }`}
                  >
                    <Icon size={21} strokeWidth={2} />
                  </span>
                ) : (
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                      active ? "bg-terracotta-wash" : ""
                    }`}
                  >
                    <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
                  </span>
                )}
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
