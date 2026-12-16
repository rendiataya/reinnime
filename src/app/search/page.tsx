import Link from "next/link";
import { Suspense } from "react";
import { altSearch, knSearch, search, titleKey, GENRES } from "@/lib/scraper";
import { CardGrid } from "@/components/AnimeCard";
import { withLikes } from "@/lib/withLikes";
import Pager from "@/components/Pager";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Cari", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const page = Math.max(1, Number(sp.page) || 1);

  if (!q) {
    return (
      <div className="space-y-6">
        <SectionTitle title="Cari Anime" />
        <form action="/search" className="md:hidden">
          <input name="q" type="search" autoFocus placeholder="Ketik judul anime…" className="surface bordered h-12 w-full rounded-full border px-5 outline-none focus:border-brand-500" />
        </form>
        <div>
          <h3 className="muted mb-3 text-sm font-semibold">Atau jelajahi berdasarkan genre</h3>
          <div className="flex flex-wrap gap-2">
            {GENRES.map((g) => (
              <Link key={g.slug} href={`/genre/${g.slug}`} className="surface bordered rounded-full border px-4 py-1.5 text-sm hover:border-brand-500 hover:text-brand-500">
                {g.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <SectionTitle title={`Hasil untuk “${q}”`} />
      {/* the heading + skeleton paint at once; results stream in when the sources answer */}
      <Suspense key={`${q}|${page}`} fallback={<ResultsSkeleton />}>
        <Results q={q} page={page} />
      </Suspense>
    </>
  );
}

async function Results({ q, page }: { q: string; page: number }) {
  // Kuronime first, then Samehadaku, then the remaining fallbacks when results are thin
  const knP = page === 1 ? knSearch(q).catch(() => []) : Promise.resolve([]);
  const altP = page === 1 ? altSearch(q).catch(() => []) : Promise.resolve([]);
  const data = await search(q, page).catch(() => ({ items: [], page, hasNext: false }));
  const kn = await knP;
  const alt = data.items.length + kn.length < 6 ? await altP : [];
  // one card per series: the same anime from another site (e.g. "ReLife" / "ReLife BD",
  // "Yuru Camp△ Season 3" / "Yuru Camp Season 3") is merged into the first source's card
  const seen = new Set<string>();
  const merged = [...kn, ...data.items, ...alt].filter((c) => {
    const k = titleKey(c.title);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const items = await withLikes(merged);
  if (!items.length) return <p className="muted py-10 text-center text-sm">Tidak ada hasil. Coba kata kunci lain.</p>;
  return (
    <>
      <CardGrid items={items} />
      <Pager page={page} hasNext={data.hasNext} make={(p) => `/search?q=${encodeURIComponent(q)}&page=${p}`} />
    </>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-busy="true" aria-label="Mencari…">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="surface-2 aspect-[3/4] animate-pulse rounded-2xl" />
          <div className="surface-2 h-4 w-3/4 animate-pulse rounded" />
        </div>
      ))}
    </div>
  );
}
