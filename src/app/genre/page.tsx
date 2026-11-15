import Link from "next/link";
import { GENRES } from "@/lib/scraper";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Genre" };

export default function GenresPage() {
  return (
    <>
      <SectionTitle title="Semua Genre" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {GENRES.map((g, i) => (
          <Link
            key={g.slug}
            href={`/genre/${g.slug}`}
            className="surface bordered group relative overflow-hidden rounded-2xl border p-4 font-semibold transition hover:border-brand-500"
          >
            <span
              className="absolute -right-4 -top-4 h-16 w-16 rounded-full opacity-20 transition group-hover:opacity-40"
              style={{ background: `hsl(${(i * 37) % 360} 80% 55%)` }}
            />
            {g.name}
          </Link>
        ))}
      </div>
    </>
  );
}
