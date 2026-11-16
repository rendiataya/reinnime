import Link from "next/link";
import { odSearch, search, GENRES } from "@/lib/scraper";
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

  const data = await search(q, page).catch(() => ({ items: [], page, hasNext: false }));
  // Samehadaku empty or down → also look on the fallback source (OtakuDesu)
  const alt = page === 1 && data.items.length < 3 ? await odSearch(q).catch(() => []) : [];
  const seen = new Set(data.items.map((c) => c.title.toLowerCase()));
  const extra = alt.filter((c) => !seen.has(c.title.toLowerCase()));
  const items = await withLikes(data.items);
  const altItems = await withLikes(extra);
  return (
    <>
      <SectionTitle title={`Hasil untuk “${q}”`} />
      {items.length > 0 || altItems.length === 0 ? <CardGrid items={items} /> : null}
      {altItems.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-1 font-bold">Dari sumber lain</h2>
          <p className="muted mb-4 text-xs">Judul ini tidak ditemukan di sumber utama, jadi diambil dari sumber cadangan.</p>
          <CardGrid items={altItems} />
        </section>
      )}
      <Pager page={page} hasNext={data.hasNext} make={(p) => `/search?q=${encodeURIComponent(q)}&page=${p}`} />
    </>
  );
}
