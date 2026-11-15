import { getAnimeList, GENRES } from "@/lib/scraper";
import { CardGrid } from "@/components/AnimeCard";
import { withLikes } from "@/lib/withLikes";
import Pager from "@/components/Pager";
import SectionTitle from "@/components/SectionTitle";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

const nameOf = (slug: string) => GENRES.find((g) => g.slug === slug)?.name || slug.replace(/-/g, " ");

export async function generateMetadata({ params }: P) {
  const slug = (await params).slug;
  const name = nameOf(slug);
  return {
    title: `Anime ${name} Sub Indo`,
    description: `Daftar anime genre ${name} subtitle Indonesia terlengkap. Nonton dan download gratis di ReinNime.`,
    alternates: { canonical: `/genre/${slug}` },
  };
}

export default async function GenrePage({ params, searchParams }: P) {
  const { slug } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const data = await getAnimeList({ genre: slug, page });
  return (
    <>
      <SectionTitle title={`Genre: ${nameOf(slug)}`} />
      <CardGrid items={await withLikes(data.items)} />
      <Pager page={page} hasNext={data.hasNext} make={(p) => `/genre/${slug}?page=${p}`} />
    </>
  );
}
