import { getLatest } from "@/lib/scraper";
import { CardGrid } from "@/components/AnimeCard";
import Pager from "@/components/Pager";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Episode Terbaru" };

export default async function Latest({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const data = await getLatest(page);
  return (
    <>
      <SectionTitle title="Episode Terbaru" />
      <CardGrid items={data.items} wide />
      <Pager page={page} hasNext={data.hasNext} make={(p) => `/latest?page=${p}`} />
    </>
  );
}
