import Link from "next/link";
import { Play } from "lucide-react";
import { getMe } from "@/lib/me";
import SearchBox from "./SearchBox";
import ThemeToggle from "./ThemeToggle";
import { Avatar, DevTag } from "./UserBadge";

export default async function Topbar() {
  const me = await getMe();
  return (
    <header className="bordered sticky top-0 z-30 border-b bg-[var(--bg)]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 md:px-6">
        <Link href="/" className="flex items-center gap-1.5 font-extrabold md:hidden">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-brand-500 text-white">
            <Play size={14} fill="currentColor" />
          </span>
        </Link>
        <div className="flex-1">
          <SearchBox />
        </div>
        <div className="md:hidden">
          <ThemeToggle />
        </div>
        {me ? (
          <Link href="/profile" className="flex shrink-0 items-center gap-2" aria-label="Profil">
            <span className="hidden text-right text-xs leading-tight lg:block">
              <span className="flex items-center justify-end gap-1.5 font-semibold">{me.dev && <DevTag />}{me.name}</span>
              <span className="muted">Lv {me.level}</span>
            </span>
            <Avatar src={me.image} name={me.name} />
          </Link>
        ) : (
          <Link
            href="/login"
            className="shrink-0 rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
          >
            Masuk
          </Link>
        )}
      </div>
    </header>
  );
}
