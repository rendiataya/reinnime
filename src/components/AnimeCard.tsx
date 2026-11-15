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
      <div className={`surface-2 relative overflow-hidden rounded-xl ${wide ? "aspect-video" : "aspect-[3/4]"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={c.image}
          alt={c.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
        <div className="absolute inset-0 hidden place-items-center opacity-0 transition group-hover:opacity-100 md:grid">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-500 text-white shadow-lg">
            <Play size={18} fill="currentColor" />
          </span>
        </div>
        {(c.episode || c.type) && (
          <span className="absolute right-1.5 top-1.5 rounded-md bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white sm:text-[11px]">
            {c.episode ? `Ep ${c.episode}` : c.type}
          </span>
        )}
        <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-2 text-[10px] font-semibold text-white sm:text-[11px]">
          {c.score && (
            <span className="flex items-center gap-0.5"><Star size={11} className="fill-yellow-400 text-yellow-400" />{c.score}</span>
          )}
          {c.likes !== undefined && (
            <span className="flex items-center gap-0.5"><Heart size={11} className="fill-brand-500 text-brand-500" />{c.likes}</span>
          )}
          {c.status && (
            <span className={`ml-auto truncate font-normal text-white/80 ${c.kind === "anime" ? "hidden sm:inline" : ""}`}>{c.status}</span>
          )}
        </div>
      </div>
      <h3 className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug group-hover:text-brand-500 sm:text-sm">{c.title}</h3>
    </Link>
  );
}

export function CardGrid({ items, wide }: { items: Card[]; wide?: boolean }) {
  if (!items.length) return <p className="muted py-16 text-center">Tidak ada hasil.</p>;
  return (
    <div
      className={`grid gap-x-2.5 gap-y-4 sm:gap-x-3 sm:gap-y-5 ${
        wide ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
      }`}
    >
      {items.map((c) => (
        <AnimeCard key={c.kind + c.slug} c={c} wide={wide} />
      ))}
    </div>
  );
}
