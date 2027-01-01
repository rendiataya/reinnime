"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  CalendarDays,
  Clock,
  History,
  Home,
  LayoutDashboard,
  LayoutGrid,
  ListVideo,
  Package,
  Settings,
  Star,
} from "lucide-react";
import { LogoMark } from "./Logo";
import { isActive } from "./nav";
import ThemeToggle from "./ThemeToggle";
import { ChangelogTrigger } from "./Changelog";

const PRIMARY_SPINE = [
  { href: "/", label: "Home", icon: Home },
  { href: "/latest", label: "Baru", icon: Clock },
  { href: "/jadwal", label: "Jadwal", icon: CalendarDays },
  { href: "/anime", label: "Katalog", icon: ListVideo },
  { href: "/batch", label: "Batch", icon: Package },
  { href: "/genre", label: "Genre", icon: LayoutGrid },
];

const UTILITY_SPINE = [
  { href: "/history", label: "Riwayat", icon: History },
  { href: "/watchlist", label: "Watchlist", icon: Bookmark },
  { href: "/favorites", label: "Favorit", icon: Star },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export default function Sidebar({ showDashboard }: { showDashboard?: boolean }) {
  const path = usePathname();
  const utilities = showDashboard
    ? [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }, ...UTILITY_SPINE]
    : UTILITY_SPINE;

  return (
    <aside className="surface fixed inset-y-0 left-0 z-40 hidden w-16 flex-col items-center py-4 md:flex">
      {/* ReinNime Brand Mark */}
      <Link
        href="/"
        aria-label="ReinNime — Home"
        className="shrink-0 transition hover:scale-105"
      >
        <LogoMark size={34} />
      </Link>

      {/* Primary Icon + Label Navigation */}
      <nav aria-label="Navigasi utama" className="mt-6 flex w-full flex-1 flex-col items-center gap-1 px-1.5">
        {PRIMARY_SPINE.map(({ href, label, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              title={label}
              className={`group relative flex w-full flex-col items-center justify-center rounded-lg py-2 transition ${
                active ? "surface-2 text-brand-500" : "muted hover:surface-2/70 hover:text-[var(--text)]"
              }`}
            >
              {active && (
                <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand-500" />
              )}
              <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
              <span
                className={`mt-1 text-[9px] font-semibold tracking-wide ${
                  active ? "text-[var(--text)]" : "muted group-hover:text-[var(--text)]"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Quiet utility icons + theme toggle */}
      <div className="flex flex-col items-center gap-1.5 pt-3">
        {utilities.map(({ href, label, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              title={label}
              aria-label={label}
              className={`grid h-9 w-9 place-items-center rounded-lg transition ${
                active
                  ? "surface-2 text-brand-500"
                  : "muted hover:surface-2 hover:text-[var(--text)]"
              }`}
            >
              <Icon size={17} strokeWidth={active ? 2.3 : 1.8} />
            </Link>
          );
        })}
        <ChangelogTrigger />
        <div className="mt-1">
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
