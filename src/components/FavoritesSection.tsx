import { Star } from "lucide-react";
import type { FavItem } from "@/lib/db";
import AnimeCard from "./AnimeCard";
import ScrollRow from "./ScrollRow";

/** Horizontal row of a user's favorite anime, shown on profiles. */
export default function FavoritesSection({ items, own }: { items: FavItem[]; own?: boolean }) {
  return (
    <section className="surface bordered rounded-2xl border p-4 md:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-bold">
        <Star size={18} className="fill-amber-400 text-amber-400" /> Anime Favorit
        <span className="muted text-sm font-normal">({items.length})</span>
      </h2>
      {items.length ? (
        <ScrollRow>
          {items.map((f) => (
            <AnimeCard
              key={f.slug}
              c={{ slug: f.slug, title: f.title, image: f.image, kind: "anime" }}
              className="w-28 shrink-0 snap-start sm:w-32"
            />
          ))}
        </ScrollRow>
      ) : (
        <p className="surface-2 muted rounded-xl p-3 text-sm">
          {own ? "Belum ada favorit. Tekan ⭐ Favoritkan di halaman anime untuk menambahkannya." : "Belum ada anime favorit."}
        </p>
      )}
    </section>
  );
}
