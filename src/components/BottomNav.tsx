"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, isActive } from "./nav";

export default function BottomNav() {
  const path = usePathname();
  return (
    <nav className="surface pb-safe fixed inset-x-0 bottom-0 z-40 md:hidden">
      <ul className="grid grid-cols-5">
        {NAV.filter((n) => n.mobile).map(({ href, label, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold transition ${
                  active ? "text-[var(--text)]" : "muted"
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 h-[2px] w-7 -translate-x-1/2 bg-brand-500" />
                )}
                <Icon size={19} strokeWidth={active ? 2.4 : 1.8} className={active ? "text-brand-500" : ""} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
