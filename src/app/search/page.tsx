import Link from "next/link";
import { altSearch, search, GENRES } from "@/lib/scraper";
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
  const alt = page === 1 && data.items.length < 3 ? await altSearch(q).catch(() => []) : [];
  // compare titles ignoring symbols/spaces ("Yuru Camp△ Season 3" = "Yuru Camp Season 3")
  const key = (t: string) => t.toLowerCase().replace(/\b(sub(title)?\s*indo(nesia)?)\b/g, "").replace(/[^a-z0-9]+/g, "");
  const seen = new Set(data.items.map((c) => key(c.title)));
  const extra = alt.filter((c) => !seen.has(key(c.title)));
  // fallback results are merged in silently — users just see one list
  const items = await withLikes([...data.items, ...extra]);
  return (
    <>
      <SectionTitle title={`Hasil untuk “${q}”`} />
      <CardGrid items={items} />
      <Pager page={page} hasNext={data.hasNext} make={(p) => `/search?q=${encodeURIComponent(q)}&page=${p}`} />
    </>
  );
}
