import Link from "next/link";
import { Clock, Flame, SortAsc, Radio, CheckCircle2, Film, Package, Sparkles } from "lucide-react";
import { getLatest, getTop10, GENRES, type Card } from "@/lib/scraper";
import { getRecommended } from "@/lib/db";
import { withLikes } from "@/lib/withLikes";
import AnimeCard, { CardGrid } from "@/components/AnimeCard";
import HeroCarousel from "@/components/HeroCarousel";
import ScrollRow from "@/components/ScrollRow";
import SectionTitle from "@/components/SectionTitle";

export const revalidate = 300;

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

export default async function Home() {
  const [topRaw, latestRaw, rec] = await Promise.all([
    getTop10().catch(() => [] as Card[]),
    getLatest(1).catch(() => null),
    getRecommended(12).catch(() => []),
  ]);
  const [top, latestItems] = await Promise.all([withLikes(topRaw), withLikes(latestRaw?.items || [])]);
  const recCards: Card[] = rec.map((r) => ({ slug: r.slug, title: r.title, image: r.image, kind: "anime", likes: r.likes }));

  return (
    <div className="space-y-8 md:space-y-10">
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

      {recCards.length > 0 && (
        <section>
          <SectionTitle title="Rekomendasi dari Pengguna" />
          <ScrollRow>
            {recCards.map((c) => (
              <AnimeCard key={c.slug} c={c} className="w-28 shrink-0 snap-start sm:w-36 md:w-40" />
            ))}
          </ScrollRow>
        </section>
      )}

      <section>
        <SectionTitle title="Episode Terbaru" href="/latest" />
        {latestRaw ? <CardGrid items={latestItems} wide /> : <p className="muted">Gagal memuat data sumber.</p>}
      </section>

      <section>
        <SectionTitle title="Genre" href="/genre" />
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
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
    </div>
  );
}
