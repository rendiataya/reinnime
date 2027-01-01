import Link from "next/link";
import { Star, Play, Heart } from "lucide-react";
import type { Card } from "@/lib/scraper";

export function hrefOf(c: Card) {
  if (c.kind === "anime") return `/anime/${c.slug}`;
  if (c.kind === "batch") return `/batch/${c.slug}`;
  return `/watch/${c.slug}`;
}

export default function AnimeCard({ c, wide, className = "" }: { c: Card; wide?: boolean; className?: string }) {
  return (
    <Link href={hrefOf(c)} className={`group block ${className}`}>
      <div className={`surface-2 relative overflow-hidden rounded-lg ${wide ? "aspect-video" : "aspect-[3/4]"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={c.image}
          alt={c.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
        <div className="absolute inset-0 hidden place-items-center opacity-0 transition group-hover:opacity-100 md:grid">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-black/80 text-white backdrop-blur-sm">
            <Play size={16} fill="currentColor" className="ml-0.5" />
          </span>
        </div>
        {(c.episode || c.type) && (
          <span className="absolute bottom-2 left-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
            {c.episode ? `EP ${c.episode}` : c.type}
          </span>
        )}
        <div className="absolute right-2 top-2 flex items-center gap-1.5 text-[10px] font-bold text-white">
          {c.score && (
            <span className="flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 text-amber-400">
              <Star size={10} className="fill-amber-400 text-amber-400" />
              {c.score}
            </span>
          )}
          {c.likes !== undefined && c.likes > 0 && (
            <span className="flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5">
              <Heart size={10} className="fill-brand-500 text-brand-500" />
              {c.likes}
            </span>
          )}
        </div>
      </div>
      <h3 className="mt-2 line-clamp-1 text-[13px] font-semibold leading-snug transition group-hover:text-brand-500 sm:text-sm">
        {c.title}
      </h3>
      {c.status && (
        <p className="muted mt-0.5 truncate text-[11px] font-medium">{c.status}</p>
      )}
    </Link>
  );
}

export function CardGrid({ items, wide }: { items: Card[]; wide?: boolean }) {
  if (!items.length) return <p className="muted py-16 text-center">Tidak ada hasil.</p>;
  return (
    <div
      className={`grid gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6 ${
        wide ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
      }`}
    >
      {items.map((c) => (
        <AnimeCard key={c.kind + c.slug} c={c} wide={wide} />
      ))}
    </div>
  );
}
