import Link from "next/link";
import { LogOut, Bookmark, Package, ListVideo, Settings, Star, Flame } from "lucide-react";
import { auth, signOut } from "@/auth";
import { History as HistoryIcon, LayoutDashboard, LayoutGrid, User as UserIcon } from "lucide-react";
import { getCatalog, getFavorites, getWatchlist, levelInfo, SECONDS_PER_XP, XP_PER_COMMENT } from "@/lib/db";
import FavoritesSection from "@/components/FavoritesSection";
import { can } from "@/lib/perms";
import BannerPicker from "./BannerPicker";
import TagPicker from "./TagPicker";
import { getMe } from "@/lib/me";
import ProfileEditor from "./ProfileEditor";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata = { title: "Profil", robots: { index: false, follow: true } };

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
  const [wl, me, catalog] = await Promise.all([getWatchlist(u.email), getMe(), getCatalog()]);
  const favs = me ? await getFavorites(me.uid).catch(() => []) : [];
  if (!me) return null;
  const lv = levelInfo(me.xp);
  const hours = Math.floor(me.watchSec / 3600);
  const mins = Math.floor((me.watchSec % 3600) / 60);
  const stat = "surface-2 rounded-xl p-3 text-center";
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <ProfileEditor name={me.name} image={me.image} level={me.level} dev={me.dev} streak={me.streak} />
      <Link href={`/u/${me.uid}`} className={row}><UserIcon size={18} className="text-brand-500" /> Lihat profil publik saya</Link>
      <FavoritesSection items={favs} own />
      <TagPicker
        owned={me.tags.map((t) => catalog.tags[t]).filter((t) => t && !t.system)}
        active={me.tag}
        name={me.name}
        level={me.level}
        dev={me.dev}
      />
      <BannerPicker owned={me.banners.map((b) => catalog.banners[b]).filter(Boolean)} active={me.banner} />
      {can(me.role, "dashboard") && (
        <Link href="/dashboard" className={row}><LayoutDashboard size={18} className="text-brand-500" /> Dashboard</Link>
      )}

      <div className="surface bordered rounded-2xl border p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">Level {lv.level}</h2>
          <span className="muted text-xs">{me.xp} / {lv.next} XP</span>
        </div>
        <div className="surface-2 mt-2 h-2.5 overflow-hidden rounded-full">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${Math.round(lv.progress * 100)}%` }} />
        </div>
        <p className="muted mt-2 text-xs">
          +{Math.round(60 / SECONDS_PER_XP)} XP tiap 1 menit menonton, +{XP_PER_COMMENT} XP tiap komentar. {lv.next - me.xp} XP lagi ke Level {lv.level + 1}.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className={stat}><p className="flex items-center justify-center gap-1 text-lg font-extrabold text-orange-500"><Flame size={17} className={me.streak ? "fill-orange-500" : ""} />{me.streak}</p><p className="muted text-[11px]">Streak (terbaik {Math.max(me.streakBest, me.streak)})</p></div>
          <div className={stat}><p className="text-lg font-extrabold">{hours}j {mins}m</p><p className="muted text-[11px]">Waktu nonton</p></div>
          <div className={stat}><p className="text-lg font-extrabold">{me.comments}</p><p className="muted text-[11px]">Komentar</p></div>
          <div className={stat}><p className="text-lg font-extrabold">{wl.length}</p><p className="muted text-[11px]">Watchlist</p></div>
        </div>
      </div>
      <Link href="/watchlist" className={row}><Bookmark size={18} className="text-brand-500" /> Watchlist</Link>
      <Link href="/favorites" className={row}><Star size={18} className="fill-amber-400 text-amber-400" /> Favorit</Link>
      <Link href="/history" className={row}><HistoryIcon size={18} className="text-brand-500" /> Riwayat & Progres Nonton</Link>
      <Link href="/genre" className={row}><LayoutGrid size={18} className="text-brand-500" /> Genre</Link>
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
