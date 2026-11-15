import Link from "next/link";
import { Star } from "lucide-react";
import { getFavorites, MAX_FAVORITES } from "@/lib/db";
import { getMe } from "@/lib/me";
import { withLikes } from "@/lib/withLikes";
import { CardGrid } from "@/components/AnimeCard";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Favorit", robots: { index: false, follow: true } };

export default async function FavoritesPage() {
  const me = await getMe();
  if (!me) {
    return (
      <div className="grid place-items-center py-24 text-center">
        <Star size={44} className="fill-amber-400 text-amber-400" />
        <h1 className="mt-4 text-xl font-bold">Kumpulkan anime favoritmu</h1>
        <p className="muted mt-1 text-sm">Masuk untuk melihat dan memamerkan favoritmu di profil.</p>
        <Link href="/login" className="mt-5 rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white">Masuk</Link>
      </div>
    );
  }
  const favs = await getFavorites(me.uid);
  const cards = await withLikes(favs.map((f) => ({ slug: f.slug, title: f.title, image: f.image, kind: "anime" as const })));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <SectionTitle title={`Favorit (${favs.length}/${MAX_FAVORITES})`} />
        <Link href={`/u/${me.uid}`} className="mb-4 text-sm font-medium text-brand-500 hover:underline">Lihat di profil publik →</Link>
      </div>
      {favs.length ? (
        <CardGrid items={cards} />
      ) : (
        <p className="muted py-16 text-center">Belum ada favorit. Tekan ⭐ Favoritkan di halaman anime untuk menambahkannya.</p>
      )}
    </>
  );
}
