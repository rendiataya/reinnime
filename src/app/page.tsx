import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ChevronRight, Clock, Flame, SortAsc, Radio, CheckCircle2, Film, Package, Sparkles, Star } from "lucide-react";
import { getAnime, getAnimeList, getLatest, getTop10, GENRES, type Card } from "@/lib/scraper";
import { annGiftState, getActiveAnnouncements, getCatalog, getRecommended, saveAnimeMeta } from "@/lib/db";
import { getMe } from "@/lib/me";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";
import AnnouncementBar from "@/components/AnnouncementBar";
import { goHref } from "@/components/ScheduleCard";
import { DAY_NAMES, getWeekSchedule, todayWIB } from "@/lib/schedule";
import { withLikes } from "@/lib/withLikes";
import AnimeCard, { CardGrid, hrefOf } from "@/components/AnimeCard";
import HeroCarousel from "@/components/HeroCarousel";
import ScrollRow from "@/components/ScrollRow";
import SectionTitle from "@/components/SectionTitle";
import StreakBar from "@/components/StreakBar";

export const revalidate = 300;
export const metadata = { alternates: { canonical: "/" } };

const MOBILE_PILLS = [
  { href: "/anime?order=update", label: "Semua", active: true },
  { href: "/anime?status=Currently+Airing", label: "Ongoing" },
  { href: "/jadwal", label: "Jadwal" },
  { href: "/anime?order=popular", label: "Populer" },
  { href: "/batch", label: "Batch" },
];

const EXPLORE = [
  { href: "/latest", label: "Episode Terbaru", icon: Clock },
  { href: "/anime?order=popular", label: "Populer", icon: Flame },
  { href: "/anime?status=Currently+Airing", label: "Sedang Tayang", icon: Radio },
  { href: "/anime?status=Finished+Airing", label: "Sudah Tamat", icon: CheckCircle2 },
  { href: "/anime?type=Movie", label: "Movie", icon: Film },
  { href: "/anime?order=title", label: "A - Z", icon: SortAsc },
  { href: "/batch", label: "Batch", icon: Package },
  { href: "/anime?order=latest", label: "Baru Ditambah", icon: Sparkles },
];

const LIST_ORDERS = [
  { v: "update", l: "Terbaru" },
  { v: "popular", l: "Populer" },
  { v: "title", l: "A-Z" },
  { v: "latest", l: "Baru Ditambah" },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ daftar?: string }> }) {
  const { daftar } = await searchParams;
  const listOrder = LIST_ORDERS.some((o) => o.v === daftar) ? daftar! : "update";
  const [topRaw, latestRaw, rec, announcements] = await Promise.all([
    getTop10().catch(() => [] as Card[]),
    getLatest(1).catch(() => null),
    getRecommended(12).catch(() => []),
    getActiveAnnouncements().catch(() => []),
  ]);
  const [me, catalog] = await Promise.all([getMe(), announcements.some((a) => a.gift) ? getCatalog() : null]);
  const annGifts = announcements.some((a) => a.gift) ? await annGiftState(announcements, me?.uid).catch(() => ({})) : {};
  const [top, latestItems, recCards] = await Promise.all([
    withLikes(topRaw),
    withLikes(latestRaw?.items || []),
    recommendedCards(rec),
  ]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: SITE_NAME,
        alternateName: ["Rein Nime", "ReinNime Sub Indo"],
        description: SITE_DESCRIPTION,
        inLanguage: "id-ID",
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
          "query-input": "required name=search_term_string",
        },
      },
      { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: SITE_NAME, url: `${SITE_URL}/`, logo: `${SITE_URL}/icon.svg` },
    ],
  };

  const leadEp = latestItems[0];
  const secondaryEps = latestItems.slice(1, 7);
  const moreEps = latestItems.slice(7);

  return (
    <div className="space-y-8 md:space-y-11">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <h1 className="sr-only">{SITE_NAME} — {SITE_TAGLINE}</h1>

      {/* Mobile quick category strip directly under the big search bar */}
      <div className="no-scrollbar h-scroll -mx-4 flex gap-2 px-4 md:hidden">
        {MOBILE_PILLS.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            className={`shrink-0 rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
              p.active ? "bg-brand-500 text-white" : "surface text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {p.label}
          </Link>
        ))}
      </div>

      <div className="relative z-10"><Suspense fallback={null}><StreakBar /></Suspense></div>
      {announcements.length > 0 && (
        <AnnouncementBar items={announcements} gifts={annGifts} catalog={catalog || undefined} authed={!!me} />
      )}

      {/* Original 3-part Editorial Hero + Live Today's Airing Timetable */}
      {top.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-8">
            <HeroCarousel items={top} />
          </div>
          <div className="lg:col-span-4">
            <Suspense fallback={<div className="surface h-[340px] animate-pulse rounded-xl" />}>
              <TodayTimetable />
            </Suspense>
          </div>
        </div>
      )}

      {/* Asymmetrical Editorial "Rilis Terbaru": 1 Large Lead + 3x2 Compact Grid on Desktop */}
      <section>
        <SectionTitle title="Rilis Terbaru" href="/latest" hrefLabel="Semua episode →" />
        {latestRaw && latestItems.length > 0 ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {leadEp && (
                <Link
                  href={hrefOf(leadEp)}
                  className="surface-2 group relative block aspect-video overflow-hidden rounded-lg lg:col-span-5 lg:aspect-auto lg:min-h-[310px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={leadEp.image}
                    alt={leadEp.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                  <span className="absolute left-3 top-3 rounded bg-brand-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Baru Rilis {leadEp.episode ? `· EP ${leadEp.episode}` : ""}
                  </span>
                  <span className="absolute right-3 top-3 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                    1080p MP4
                  </span>
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <h3 className="line-clamp-2 text-lg font-extrabold leading-snug text-white transition group-hover:text-brand-400 md:text-xl">
                      {leadEp.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-white/75">
                      {leadEp.status || "Baru rilis"} · Direct MP4 &amp; Filedon HD
                    </p>
                  </div>
                </Link>
              )}

              <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:col-span-7 lg:gap-x-3.5 lg:gap-y-4">
                {secondaryEps.map((c) => (
                  <AnimeCard key={c.kind + c.slug} c={c} wide />
                ))}
              </div>
            </div>

            {moreEps.length > 0 && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-4">
                {moreEps.slice(0, 8).map((c) => (
                  <AnimeCard key={c.kind + c.slug} c={c} wide />
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="muted">Gagal memuat data sumber.</p>
        )}
      </section>

      {/* Print-Catalog "Peringkat Minggu Ini" with Index Numbers ABOVE Posters */}
      {top.length > 1 && (
        <section>
          <SectionTitle title="Peringkat Minggu Ini" subtitle="Berdasarkan penonton aktif" />
          <ScrollRow>
            {top.map((c, i) => (
              <Link
                key={c.slug}
                href={`/anime/${c.slug}`}
                className="group w-32 shrink-0 snap-start sm:w-40 md:w-44"
              >
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span
                    className={`text-sm font-black tabular-nums ${
                      i === 0 ? "text-brand-500" : "muted"
                    }`}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {c.score && (
                    <span className="flex items-center gap-0.5 text-[11px] font-bold text-amber-400">
                      <Star size={10} className="fill-amber-400 text-amber-400" />
                      {c.score}
                    </span>
                  )}
                </div>
                <div className="surface-2 relative aspect-[3/4] overflow-hidden rounded-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.image}
                    alt={c.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <h3 className="mt-2 line-clamp-1 text-[13px] font-semibold transition group-hover:text-brand-500">
                  {c.title}
                </h3>
              </Link>
            ))}
          </ScrollRow>
        </section>
      )}

      {/* Genre Strip (borderless flat chips) */}
      <section>
        <SectionTitle title="Genre" href="/genre" />
        <div className="no-scrollbar h-scroll -mx-4 flex gap-2 px-4 md:mx-0 md:flex-wrap md:px-0">
          {GENRES.slice(0, 18).map((g) => (
            <Link
              key={g.slug}
              href={`/genre/${g.slug}`}
              className="surface shrink-0 rounded-md px-3.5 py-1.5 text-xs font-semibold transition hover:bg-brand-500 hover:text-white"
            >
              {g.name}
            </Link>
          ))}
        </div>
      </section>

      {/* Explore Grid (borderless surface cards) */}
      <section>
        <SectionTitle title="Jelajahi" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {EXPLORE.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="surface group flex items-center gap-3 rounded-lg p-3 text-sm font-semibold transition hover:surface-2 sm:p-3.5"
            >
              <span className="surface-2 grid h-8 w-8 shrink-0 place-items-center rounded-md text-brand-500 transition group-hover:bg-brand-500 group-hover:text-white">
                <Icon size={16} />
              </span>
              <span className="truncate">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* User Recommendations */}
      <section>
        <SectionTitle title="Rekomendasi dari Pengguna" />
        {recCards.length ? (
          <ScrollRow>
            {recCards.map((c) => (
              <AnimeCard key={c.slug} c={c} className="w-32 shrink-0 snap-start sm:w-40 md:w-44" />
            ))}
          </ScrollRow>
        ) : (
          <p className="surface muted rounded-lg p-5 text-center text-sm">
            Belum ada rekomendasi. Beri ❤ pada anime favoritmu agar muncul di sini.
          </p>
        )}
      </section>

      {/* Catalog List */}
      <section id="daftar" className="scroll-mt-20">
        <SectionTitle title="Daftar Anime" href={`/anime?order=${listOrder}`} />
        <div className="no-scrollbar h-scroll -mx-4 mb-4 flex gap-2 px-4 md:mx-0 md:px-0">
          {LIST_ORDERS.map((o) => (
            <Link
              key={o.v}
              href={o.v === "update" ? "/#daftar" : `/?daftar=${o.v}#daftar`}
              scroll={false}
              replace
              className={`shrink-0 rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                o.v === listOrder ? "bg-brand-500 text-white" : "surface muted hover:text-[var(--text)]"
              }`}
            >
              {o.l}
            </Link>
          ))}
        </div>
        <Suspense key={listOrder} fallback={<ListSkeleton />}>
          <AnimeListSection order={listOrder} />
        </Suspense>
      </section>
    </div>
  );
}

/** Compact "Tayang Hari Ini" editorial timetable sitting beside the Hero on Desktop. */
async function TodayTimetable() {
  const day = todayWIB();
  const week = await getWeekSchedule().catch(() => null);
  const items = week?.[day] || [];
  if (!items.length) return null;

  return (
    <aside className="surface rounded-xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em]">Tayang Hari Ini</span>
        <Link href="/jadwal" className="text-[10px] font-bold uppercase tracking-wider text-brand-500 hover:underline">
          {DAY_NAMES[day]} · WIB
        </Link>
      </div>
      <div className="space-y-1.5">
        {items.slice(0, 5).map((s, idx) => (
          <a
            key={s.id}
            href={goHref(s)}
            className={`group flex items-center gap-3 rounded-lg p-2 transition ${
              idx === 0 ? "surface-2" : "hover:surface-2"
            }`}
          >
            <span
              className={`w-11 shrink-0 truncate text-xs font-bold tabular-nums ${
                idx === 0 ? "text-brand-500" : "muted"
              }`}
            >
              {s.date || `0${idx + 1}`}
            </span>
            <div className="surface-3 h-10 w-8 shrink-0 overflow-hidden rounded">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold transition group-hover:text-brand-500">
                {s.title}
              </p>
              <p className="muted text-[11px]">
                {s.episode ? `Episode ${s.episode}` : "Sub Indo"}
              </p>
            </div>
            <ArrowRight size={14} className="muted shrink-0 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
          </a>
        ))}
      </div>
    </aside>
  );
}

/** Anime list on the home page (streams in, so it never delays the rest of Home). */
async function AnimeListSection({ order }: { order: string }) {
  const data = await getAnimeList({ order, page: 1 }).catch(() => null);
  if (!data) return <p className="muted">Gagal memuat daftar anime.</p>;
  const items = await withLikes(data.items);
  return (
    <>
      <CardGrid items={items} />
      {data.hasNext && (
        <div className="mt-6 flex justify-center">
          <Link
            href={`/anime?order=${order}&page=2`}
            className="surface flex items-center gap-1.5 rounded-md px-5 py-2.5 text-xs font-bold transition hover:bg-brand-500 hover:text-white"
          >
            Lihat lebih banyak <ChevronRight size={15} />
          </Link>
        </div>
      )}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i}>
          <div className="surface-2 aspect-[3/4] rounded-lg" />
          <div className="surface-2 mt-2 h-3 w-3/4 rounded" />
        </div>
      ))}
    </div>
  );
}

/** Build cards for liked anime; fetch title/poster for any that were only liked via an episode. */
async function recommendedCards(rec: Awaited<ReturnType<typeof getRecommended>>): Promise<Card[]> {
  const cards = await Promise.all(
    rec.map(async (r) => {
      let meta = r.meta;
      if (!meta) {
        const a = await getAnime(r.slug).catch(() => null);
        if (!a) return null;
        meta = { slug: r.slug, title: a.title, image: a.image };
        await saveAnimeMeta(meta).catch(() => {});
      }
      return { slug: r.slug, title: meta.title, image: meta.image, kind: "anime" as const, likes: r.likes };
    }),
  );
  return cards.filter((c): c is NonNullable<typeof c> => !!c);
}
