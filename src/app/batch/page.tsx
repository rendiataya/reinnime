import { getBatchList } from "@/lib/scraper";
import { CardGrid } from "@/components/AnimeCard";
import Pager from "@/components/Pager";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Download Batch" };

export default async function BatchList({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const data = await getBatchList(page);
  return (
    <>
      <SectionTitle title="Download Batch" />
      <CardGrid items={data.items} />
      <Pager page={page} hasNext={data.hasNext} make={(p) => `/batch?page=${p}`} />
    </>
  );
}
