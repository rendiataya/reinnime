"use client";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Heart, Star } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Card } from "@/lib/scraper";

/** Swipeable Top-10 hero: scroll-snap for touch, arrows + dots for mouse, auto-advance. */
export default function HeroCarousel({ items }: { items: Card[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = useCallback((n: number) => {
    const el = ref.current;
    if (!el) return;
    const idx = (n + items.length) % items.length;
    el.scrollTo({ left: idx * el.clientWidth, behavior: "smooth" });
  }, [items.length]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => setI(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (paused || items.length < 2) return;
    const t = setTimeout(() => go(i + 1), 6000);
    return () => clearTimeout(t);
  }, [i, paused, go, items.length]);

  const arrow = "absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-brand-500 sm:grid";

  return (
    <section
      className="relative overflow-hidden rounded-3xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <div ref={ref} className="no-scrollbar h-scroll flex snap-x snap-mandatory">
        {items.map((c, idx) => (
          <Link key={c.slug} href={`/anime/${c.slug}`} className="relative w-full shrink-0 snap-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.image} alt="" referrerPolicy="no-referrer" loading={idx ? "lazy" : "eager"} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
            <div className="relative flex min-h-[200px] items-center gap-4 bg-gradient-to-r from-black/85 via-black/55 to-black/10 p-4 pb-9 sm:min-h-[260px] sm:gap-6 sm:p-8 md:p-10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image} alt={c.title} referrerPolicy="no-referrer" loading={idx ? "lazy" : "eager"} className="aspect-[3/4] w-24 shrink-0 rounded-xl object-cover shadow-2xl sm:w-36 md:w-44" />
              <div className="min-w-0 text-white">
                <span className="rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-bold sm:text-xs">#{idx + 1} Top Minggu Ini</span>
                <h2 className="mt-2 line-clamp-2 text-lg font-extrabold leading-tight sm:mt-3 sm:line-clamp-3 sm:text-2xl md:text-4xl">{c.title}</h2>
                <div className="mt-2 flex items-center gap-3 text-xs sm:text-sm">
                  {c.score && <span className="flex items-center gap-1"><Star size={14} className="fill-yellow-400 text-yellow-400" /> {c.score}</span>}
                  {c.likes !== undefined && <span className="flex items-center gap-1"><Heart size={14} className="fill-brand-500 text-brand-500" /> {c.likes}</span>}
                </div>
                <span className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black sm:mt-4 sm:px-5 sm:py-2 sm:text-sm">Tonton Sekarang</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
      {items.length > 1 && (
        <>
          <button aria-label="Sebelumnya" onClick={() => go(i - 1)} className={`${arrow} left-3`}><ChevronLeft size={20} /></button>
          <button aria-label="Berikutnya" onClick={() => go(i + 1)} className={`${arrow} right-3`}><ChevronRight size={20} /></button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {items.map((c, idx) => (
              <button
                key={c.slug}
                aria-label={`Slide ${idx + 1}`}
                onClick={() => go(idx)}
                className={`h-1.5 rounded-full transition-all ${idx === i ? "w-5 bg-brand-500" : "w-1.5 bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
