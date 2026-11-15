import Link from "next/link";
import { Play } from "lucide-react";
import { auth } from "@/auth";
import SearchBox from "./SearchBox";
import ThemeToggle from "./ThemeToggle";

export default async function Topbar() {
  const session = await auth();
  const user = session?.user;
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
        {user ? (
          <Link href="/profile" className="shrink-0" aria-label="Profil">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={user.image || ""}
              alt=""
              referrerPolicy="no-referrer"
              className="surface-2 h-9 w-9 rounded-full object-cover"
            />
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
