import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import SearchBox from "./SearchBox";
import ThemeToggle from "./ThemeToggle";
import { Avatar, DevTag } from "./UserBadge";
import { ChangelogTrigger } from "./Changelog";

const QUICK_FILTERS = [
  { href: "/anime?order=update", label: "Semua" },
  { href: "/anime?status=Currently+Airing", label: "Ongoing" },
  { href: "/anime?status=Finished+Airing", label: "Tamat" },
  { href: "/anime?type=Movie", label: "Movie" },
];

export default async function Topbar() {
  const me = await getMe();
  const showDash = !!me && !me.blocked && can(me.role, "dashboard");
  return (
    <header className="sticky top-0 z-30 bg-[var(--bg)]/90 backdrop-blur-md">
      <div className="mx-auto max-w-[1400px] px-4 py-3 md:px-7 md:py-3.5">
        {/* Top Row: Brand on mobile + Search on desktop + Profile */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 md:hidden" aria-label="ReinNime — Home">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-brand-500 text-xs font-black text-white">
              R
            </span>
            <span className="text-sm font-extrabold tracking-[0.12em]">REINNIME</span>
          </Link>

          {/* Desktop Search + Quick Filters */}
          <div className="hidden flex-1 items-center gap-4 md:flex">
            <div className="w-full max-w-md">
              <SearchBox />
            </div>
            <nav aria-label="Filter cepat" className="hidden items-center gap-1 lg:flex">
              {QUICK_FILTERS.map((f) => (
                <Link
                  key={f.href}
                  href={f.href}
                  className="muted rounded-md px-3 py-1.5 text-xs font-semibold transition hover:surface-2 hover:text-[var(--text)]"
                >
                  {f.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className="muted hidden text-[11px] font-bold tracking-[0.14em] xl:inline">
              REINNIME / SUB INDO
            </span>
            <div className="flex items-center gap-1.5 md:hidden">
              {showDash && (
                <Link
                  href="/dashboard"
                  aria-label="Dashboard Admin"
                  title="Dashboard Admin"
                  className="surface-2 grid h-8 w-8 place-items-center rounded-lg text-brand-500 transition hover:bg-brand-500 hover:text-white"
                >
                  <LayoutDashboard size={15} />
                </Link>
              )}
              <ChangelogTrigger compact />
              <ThemeToggle />
            </div>
            {me ? (
              <Link href="/profile" className="flex shrink-0 items-center gap-2.5" aria-label="Profil">
                <span className="hidden text-right text-xs leading-tight lg:block">
                  <span className="flex items-center justify-end gap-1.5 font-semibold">
                    {me.dev && <DevTag />}
                    {me.name}
                  </span>
                  <span className="muted text-[11px]">Lv {me.level}</span>
                </span>
                <Avatar src={me.image} name={me.name} />
              </Link>
            ) : (
              <Link
                href="/login"
                className="shrink-0 rounded-md bg-brand-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-600"
              >
                Masuk
              </Link>
            )}
          </div>
        </div>

        {/* Dedicated BIG Full-Width Search Bar on Mobile */}
        <div className="mt-2.5 md:hidden">
          <SearchBox large />
        </div>
      </div>
    </header>
  );
}
