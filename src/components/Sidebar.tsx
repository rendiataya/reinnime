"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Play } from "lucide-react";
import { NAV, isActive } from "./nav";
import ThemeToggle from "./ThemeToggle";

export default function Sidebar({ showDashboard }: { showDashboard?: boolean }) {
  const path = usePathname();
  const items = showDashboard ? [...NAV, { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, mobile: false }] : NAV;
  return (
    <aside className="surface bordered fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r md:flex">
      <Link href="/" className="flex h-16 items-center gap-2 px-5 text-lg font-extrabold tracking-tight">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-white">
          <Play size={16} fill="currentColor" />
        </span>
        Rein<span className="text-brand-500">Nime</span>
      </Link>
      <nav className="flex-1 space-y-1 px-3 py-2">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active ? "bg-brand-500/10 text-brand-500" : "muted hover:surface-2 hover:text-[var(--text)]"
              }`}
            >
              <Icon size={19} strokeWidth={active ? 2.4 : 2} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="bordered flex items-center justify-between border-t px-5 py-4 text-sm">
        <span className="muted">Tema</span>
        <ThemeToggle />
      </div>
    </aside>
  );
}
