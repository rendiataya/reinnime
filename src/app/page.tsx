import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Clock, Flame, SortAsc, Radio, CheckCircle2, Film, Package, Sparkles } from "lucide-react";
import { getAnime, getAnimeList, getLatest, getTop10, GENRES, type Card } from "@/lib/scraper";
import { annGiftState, getActiveAnnouncements, getCatalog, getRecommended, saveAnimeMeta } from "@/lib/db";
import { getMe } from "@/lib/me";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";
import AnnouncementBar from "@/components/AnnouncementBar";
import ScheduleCard from "@/components/ScheduleCard";
import { DAY_NAMES, getWeekSchedule, todayWIB } from "@/lib/schedule";
import { withLikes } from "@/lib/withLikes";
import AnimeCard, { CardGrid } from "@/components/AnimeCard";
import HeroCarousel from "@/components/HeroCarousel";
import ScrollRow from "@/components/ScrollRow";
import SectionTitle from "@/components/SectionTitle";
import StreakBar from "@/components/StreakBar";

export const revalidate = 300;
export const metadata = { alternates: { canonical: "/" } };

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

  return (
    <div className="space-y-8 md:space-y-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <h1 className="sr-only">{SITE_NAME} — {SITE_TAGLINE}</h1>
      <div className="-mb-4 md:-mb-6"><Suspense fallback={null}><StreakBar /></Suspense></div>
      {announcements.length > 0 && (
        <AnnouncementBar items={announcements} gifts={annGifts} catalog={catalog || undefined} authed={!!me} />
      )}
      {top.length > 0 && <HeroCarousel items={top} />}

      {top.length > 1 && (
        <section>
          <SectionTitle title="Top 10 Minggu Ini" />
          <ScrollRow>
            {top.map((c, i) => (
              <Link key={c.slug} href={`/anime/${c.slug}`} className="group relative w-28 shrink-0 snap-start sm:w-36 md:w-40">
                <div className="surface-2 relative aspect-[3/4] overflow-hidden rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.image} alt={c.title} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition group-hover:scale-105" />
                  <span className="absolute bottom-0 left-1 text-4xl font-black text-white [text-shadow:0_2px_12px_rgba(0,0,0,.8)] sm:text-5xl">{i + 1}</span>
                </div>
                <h3 className="mt-1.5 line-clamp-2 text-[13px] font-semibold group-hover:text-brand-500 sm:text-sm">{c.title}</h3>
              </Link>
            ))}
          </ScrollRow>
        </section>
      )}

      <section>
        <SectionTitle title="Episode Terbaru" href="/latest" />
        {latestRaw ? <CardGrid items={latestItems} wide /> : <p className="muted">Gagal memuat data sumber.</p>}
      </section>

      <Suspense fallback={null}>
        <TodaySchedule />
      </Suspense>

      <section>
        <SectionTitle title="Genre" href="/genre" />
        <div className="no-scrollbar -mx-4 flex gap-2 h-scroll px-4 md:mx-0 md:flex-wrap md:px-0">
          {GENRES.slice(0, 18).map((g) => (
            <Link key={g.slug} href={`/genre/${g.slug}`} className="surface bordered shrink-0 rounded-full border px-4 py-1.5 text-sm hover:border-brand-500 hover:text-brand-500">
              {g.name}
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Jelajahi" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {EXPLORE.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="surface bordered flex items-center gap-3 rounded-2xl border p-3 text-sm font-semibold transition hover:border-brand-500 hover:text-brand-500 sm:p-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500/10 text-brand-500"><Icon size={18} /></span>
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Rekomendasi dari Pengguna" />
        {recCards.length ? (
          <ScrollRow>
            {recCards.map((c) => (
              <AnimeCard key={c.slug} c={c} className="w-28 shrink-0 snap-start sm:w-36 md:w-40" />
            ))}
          </ScrollRow>
        ) : (
          <p className="surface bordered muted rounded-2xl border p-5 text-center text-sm">
            Belum ada rekomendasi. Beri ❤ pada anime favoritmu agar muncul di sini.
          </p>
        )}
      </section>

      <section id="daftar" className="scroll-mt-20">
        <SectionTitle title="Daftar Anime" href={`/anime?order=${listOrder}`} />
        <div className="no-scrollbar h-scroll -mx-4 mb-4 flex gap-2 px-4 md:mx-0 md:px-0">
          {LIST_ORDERS.map((o) => (
            <Link
              key={o.v}
              href={o.v === "update" ? "/#daftar" : `/?daftar=${o.v}#daftar`}
              scroll={false}
              replace
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${o.v === listOrder ? "bg-brand-500 text-white" : "surface-2 hover:text-brand-500"}`}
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

/** "Jadwal Hari Ini": today's airing anime (WIB), streamed in after the rest of Home. */
async function TodaySchedule() {
  const day = todayWIB();
  const week = await getWeekSchedule().catch(() => null);
  const items = week?.[day] || [];
  if (!items.length) return null;
  return (
    <section>
      <SectionTitle title={`Jadwal Hari Ini · ${DAY_NAMES[day]}`} href="/jadwal" />
      <ScrollRow>
        {items.map((s) => (
          <ScheduleCard key={s.id} s={s} className="w-28 shrink-0 snap-start sm:w-36 md:w-40" />
        ))}
      </ScrollRow>
    </section>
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
            className="surface bordered flex items-center gap-1.5 rounded-full border px-6 py-2.5 text-sm font-semibold hover:border-brand-500 hover:text-brand-500"
          >
            Lihat lebih banyak <ChevronRight size={16} />
          </Link>
        </div>
      )}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i}>
          <div className="surface-2 aspect-[3/4] rounded-xl" />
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
