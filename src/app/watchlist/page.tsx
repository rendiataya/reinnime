import Link from "next/link";
import { Bookmark } from "lucide-react";
import { auth } from "@/auth";
import { getWatchlist } from "@/lib/db";
import { CardGrid } from "@/components/AnimeCard";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Watchlist", robots: { index: false, follow: true } };

export default async function WatchlistPage() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) {
    return (
      <div className="grid place-items-center py-24 text-center">
        <Bookmark size={44} className="text-brand-500" />
        <h1 className="mt-4 text-xl font-bold">Simpan anime favoritmu</h1>
        <p className="muted mt-1 text-sm">Masuk untuk melihat watchlist.</p>
        <Link href="/login" className="mt-5 rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white">Masuk</Link>
      </div>
    );
  }
  const list = await getWatchlist(email);
  return (
    <>
      <SectionTitle title={`Watchlist (${list.length})`} />
      {list.length ? (
        <CardGrid items={list.map((w) => ({ slug: w.slug, title: w.title, image: w.image, kind: "anime" as const }))} />
      ) : (
        <p className="muted py-16 text-center">Watchlist masih kosong. Tambahkan dari halaman anime.</p>
      )}
    </>
  );
}
