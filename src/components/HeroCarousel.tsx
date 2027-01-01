"use client";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Heart, Play, Star } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Card } from "@/lib/scraper";

/**
 * Editorial Poster-Led Hero Showcase:
 * Portrait key visual with oversized index number on the left, clean typography & CTAs on the right.
 */
export default function HeroCarousel({ items }: { items: Card[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = useCallback(
    (n: number) => setI((n + items.length) % items.length),
    [items.length],
  );

  useEffect(() => {
    if (paused || items.length < 2) return;
    const t = setTimeout(() => go(i + 1), 6500);
    return () => clearTimeout(t);
  }, [i, paused, go, items.length]);

  const c = items[i];
  if (!c) return null;
  const num = String(i + 1).padStart(2, "0");

  return (
    <section
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      {/* Mobile: compact side-by-side featured card; Desktop: open borderless editorial split */}
      <div className="surface flex items-stretch gap-4 rounded-xl p-3 sm:gap-6 sm:p-5 lg:bg-transparent lg:p-0">
        {/* Crisp Portrait Key Visual */}
        <Link
          href={`/anime/${c.slug}`}
          className="surface-2 group relative aspect-[3/4] w-28 shrink-0 overflow-hidden rounded-lg sm:w-44 lg:w-60"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={c.image}
            alt={c.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/75 to-transparent" />
          <span className="absolute left-2.5 top-1.5 text-xl font-black tabular-nums leading-none text-white sm:text-2xl lg:text-3xl">
            {num}
          </span>
          <span className="absolute right-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
            1080p
          </span>
        </Link>

        {/* Typographic Spotlight */}
        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5 lg:py-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-500 sm:text-[11px]">
              {num} · Pilihan Minggu Ini
            </p>
            <Link href={`/anime/${c.slug}`} className="group mt-1.5 block sm:mt-2.5">
              <h2 className="line-clamp-2 text-lg font-extrabold leading-tight tracking-tight transition group-hover:text-brand-500 sm:text-2xl lg:line-clamp-3 lg:text-4xl lg:leading-[1.08]">
                {c.title}
              </h2>
            </Link>

            <div className="muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium sm:mt-3 sm:text-sm">
              {c.score && (
                <span className="flex items-center gap-1 font-bold text-amber-400">
                  <Star size={13} className="fill-amber-400 text-amber-400" />
                  {c.score}
                </span>
              )}
              {c.likes !== undefined && (
                <span className="flex items-center gap-1">
                  <Heart size={13} className="fill-brand-500 text-brand-500" />
                  {c.likes}
                </span>
              )}
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">Sub Indo · Direct MP4</span>
            </div>

            <p className="muted mt-3 hidden max-w-lg text-sm leading-relaxed lg:line-clamp-2">
              Streaming cepat tanpa iklan dengan kualitas 720p &amp; 1080p langsung di pemutar bawaan ReinNime.
            </p>
          </div>

          {/* Actions + Slide Controls */}
          <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-5">
            <Link
              href={`/anime/${c.slug}`}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand-500 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-600 sm:px-5 sm:py-2.5 sm:text-sm"
            >
              <Play size={14} fill="currentColor" />
              Tonton Sekarang
            </Link>
            <Link
              href={`/anime/${c.slug}`}
              className="surface-2 hidden rounded-md px-4 py-2.5 text-sm font-semibold transition hover:surface-3 sm:inline-flex"
            >
              Detail
            </Link>

            {items.length > 1 && (
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Sebelumnya"
                  onClick={() => go(i - 1)}
                  className="surface-2 grid h-8 w-8 place-items-center rounded-md transition hover:bg-brand-500 hover:text-white"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Berikutnya"
                  onClick={() => go(i + 1)}
                  className="surface-2 grid h-8 w-8 place-items-center rounded-md transition hover:bg-brand-500 hover:text-white"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Minimal index indicator bars */}
          {items.length > 1 && (
            <div className="mt-3 hidden items-center gap-1.5 sm:flex">
              {items.slice(0, 6).map((item, idx) => (
                <button
                  key={item.slug}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => go(idx)}
                  className={`h-[3px] rounded-full transition-all ${
                    idx === i ? "w-7 bg-brand-500" : "w-2.5 bg-[var(--surface-3)] hover:bg-[var(--muted)]"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
