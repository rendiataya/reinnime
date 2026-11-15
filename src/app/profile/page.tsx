import Link from "next/link";
import { LogOut, Bookmark, Package, ListVideo, Settings } from "lucide-react";
import { auth, signOut } from "@/auth";
import { getWatchlist } from "@/lib/db";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata = { title: "Profil" };

export default async function ProfilePage() {
  const session = await auth();
  const u = session?.user;
  const row = "surface bordered flex items-center gap-3 rounded-2xl border p-4 text-sm font-medium hover:border-brand-500";
  if (!u?.email) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <div className="surface bordered rounded-2xl border p-6 text-center">
          <h1 className="text-lg font-bold">Belum masuk</h1>
          <p className="muted mt-1 text-sm">Masuk untuk watchlist, like, dan komentar.</p>
          <Link href="/login" className="mt-4 inline-block rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white">Masuk dengan Google</Link>
        </div>
        <Link href="/settings" className={row}><Settings size={18} className="text-brand-500" /> Pengaturan tema</Link>
        <Link href="/anime" className={row}><ListVideo size={18} className="text-brand-500" /> Daftar Anime</Link>
        <Link href="/batch" className={row}><Package size={18} className="text-brand-500" /> Download Batch</Link>
      </div>
    );
  }
  const wl = await getWatchlist(u.email);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="surface bordered flex items-center gap-4 rounded-2xl border p-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={u.image || ""} alt="" referrerPolicy="no-referrer" className="surface-2 h-16 w-16 rounded-full" />
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold">{u.name}</h1>
          <p className="muted truncate text-sm">{u.email}</p>
          <p className="mt-1 text-xs"><b>{wl.length}</b> anime di watchlist</p>
        </div>
      </div>
      <Link href="/watchlist" className={row}><Bookmark size={18} className="text-brand-500" /> Watchlist</Link>
      <Link href="/anime" className={row}><ListVideo size={18} className="text-brand-500" /> Daftar Anime</Link>
      <Link href="/batch" className={row}><Package size={18} className="text-brand-500" /> Download Batch</Link>
      <Link href="/settings" className={row}><Settings size={18} className="text-brand-500" /> Pengaturan tema</Link>
      <div className={row}>
        <span className="flex-1">Mode gelap / terang</span>
        <ThemeToggle />
      </div>
      <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>
        <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-500/10 p-4 text-sm font-bold text-brand-500 hover:bg-brand-500/20">
          <LogOut size={18} /> Keluar
        </button>
      </form>
    </div>
  );
}
