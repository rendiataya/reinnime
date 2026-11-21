import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, CalendarDays, Clock, Flame, MessageSquare, Pencil } from "lucide-react";
import { getCatalog, getFavorites, getHistory, getProfileByUid, isProtected, levelInfo } from "@/lib/db";
import HistoryList from "@/components/HistoryList";
import { History as HistoryIcon } from "lucide-react";
import FavoritesSection from "@/components/FavoritesSection";
import { getMe } from "@/lib/me";
import { can, untilText } from "@/lib/perms";
import UserBadge, { Avatar } from "@/components/UserBadge";
import { BannerLayer } from "@/components/TagChip";
import UserAdmin from "@/components/UserAdmin";

type P = { params: Promise<{ uid: string }> };

export async function generateMetadata({ params }: P) {
  const { uid } = await params;
  const p = /^[0-9a-f]{16}$/.test(uid) ? await getProfileByUid(uid).catch(() => null) : null;
  // user profiles stay out of search engines (privacy)
  return { title: p ? `Profil ${p.name}` : "Profil", robots: { index: false, follow: true } };
}

export default async function PublicProfile({ params }: P) {
  const { uid } = await params;
  if (!/^[0-9a-f]{16}$/.test(uid)) notFound();
  const [p, me, catalog, favs, history] = await Promise.all([
    getProfileByUid(uid), getMe(), getCatalog(), getFavorites(uid).catch(() => []), getHistory(uid, 30).catch(() => []),
  ]);
  if (!p) notFound();

  const banner = p.banner ? catalog.banners[p.banner] : undefined;
  const tags = p.tag && catalog.tags[p.tag] ? [catalog.tags[p.tag]] : [];
  const lv = levelInfo(p.xp);
  const isMe = me?.uid === p.uid;
  const canMod = can(me?.role, "moderate");
  const hours = Math.floor(p.watchSec / 3600);
  const mins = Math.floor((p.watchSec % 3600) / 60);
  const stat = "surface-2 rounded-xl p-3 text-center";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="surface bordered overflow-hidden rounded-3xl border">
        <div className="relative h-32 sm:h-44">
          {banner ? <BannerLayer banner={banner} /> : <div className="absolute inset-0 bg-gradient-to-br from-brand-500/40 to-brand-500/5" />}
        </div>
        <div className="relative px-5 pb-5">
          <div className="-mt-12 flex items-end justify-between gap-3">
            <div className="rounded-full border-4 border-[var(--surface)]">
              <Avatar src={p.image} name={p.name} size={92} />
            </div>
            {isMe && (
              <Link href="/profile" className="surface-2 mb-1 flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold hover:text-brand-500">
                <Pencil size={13} /> Edit profil
              </Link>
            )}
          </div>
          <h1 className="mt-3 text-xl">
            <UserBadge name={p.name} level={p.level} dev={p.dev} tags={tags} streak={p.streak} />
          </h1>
          <p className="muted mt-1 flex items-center gap-1.5 text-xs">
            <CalendarDays size={13} />
            {p.createdAt ? `Bergabung ${new Date(p.createdAt).toLocaleDateString("id-ID", { month: "long", year: "numeric" })}` : "Anggota ReinNime"}
            {p.role === "admin" && <span className="rounded bg-violet-500 px-1.5 text-[10px] font-bold text-white">ADMIN</span>}
          </p>
          {(p.blocked || p.mutedUntil > Date.now()) && (canMod || isMe) && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-500">
              <Ban size={13} /> {p.blocked ? "Akun diblokir" : `Di-mute · ${untilText(p.mutedUntil)} lagi`}
            </p>
          )}

          <div className="mt-4">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-bold">Level {lv.level}</span>
              <span className="muted">{p.xp} / {lv.next} XP</span>
            </div>
            <div className="surface-2 mt-1.5 h-2 overflow-hidden rounded-full">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round(lv.progress * 100)}%` }} />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className={stat}><p className="flex items-center justify-center gap-1 text-lg font-extrabold text-orange-500"><Flame size={16} className={p.streak ? "fill-orange-500" : ""} />{p.streak}</p><p className="muted text-[11px]">Streak hari</p></div>
            <div className={stat}><p className="flex items-center justify-center gap-1 text-lg font-extrabold"><Clock size={16} />{hours}j {mins}m</p><p className="muted text-[11px]">Waktu nonton</p></div>
            <div className={stat}><p className="flex items-center justify-center gap-1 text-lg font-extrabold"><MessageSquare size={16} />{p.comments}</p><p className="muted text-[11px]">Komentar</p></div>
          </div>
        </div>
      </section>

      <FavoritesSection items={favs} own={isMe} />

      <section className="surface bordered rounded-2xl border p-4 md:p-5">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold"><HistoryIcon size={18} className="text-brand-500" /> Riwayat Nonton</h2>
          {isMe && <Link href="/history" className="text-xs font-semibold text-brand-500 hover:underline">Lihat semua</Link>}
        </div>
        <p className="muted -mt-1 mb-3 text-[11px]">Episode dihitung selesai jika ditonton ≥ 80% (±19 menit). Waktu dihitung dari halaman nonton yang terbuka & aktif.</p>
        <HistoryList items={history} own={isMe} />
      </section>

      {canMod && me && (
        <UserAdmin
          user={{ uid: p.uid, name: p.name, role: p.role, tags: p.tags, banners: p.banners, mutedUntil: p.mutedUntil, blocked: p.blocked, protected: isProtected(p.uid) || p.dev }}
          catalog={catalog}
          selfUid={me.uid}
        />
      )}
    </div>
  );
}
