import Link from "next/link";
import { getAnimeList } from "@/lib/scraper";
import { withLikes } from "@/lib/withLikes";
import { CardGrid } from "@/components/AnimeCard";
import Pager from "@/components/Pager";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Daftar Anime" };

const ORDERS = [
  { v: "update", l: "Terbaru" },
  { v: "popular", l: "Populer" },
  { v: "title", l: "A-Z" },
  { v: "latest", l: "Baru Ditambah" },
];
const STATUSES = ["Currently Airing", "Finished Airing"];
const TYPES = ["TV", "Movie", "ONA", "OVA", "Special"];

type SP = { page?: string; order?: string; status?: string; type?: string };

export default async function AnimeList({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const order = ORDERS.some((o) => o.v === sp.order) ? sp.order! : "update";
  const status = STATUSES.includes(sp.status || "") ? sp.status : undefined;
  const type = TYPES.includes(sp.type || "") ? sp.type : undefined;
  const data = await getAnimeList({ page, order, status, type });
  const items = await withLikes(data.items);

  const qs = (o: Partial<SP>) => {
    const p = new URLSearchParams();
    const m = { order, status, type, ...o };
    for (const [k, v] of Object.entries(m)) if (v) p.set(k, String(v));
    return `/anime?${p}`;
  };
  const chip = (on: boolean) => `shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${on ? "bg-brand-500 text-white" : "surface-2"}`;
  const title = type === "Movie" ? "Anime Movie" : status === "Currently Airing" ? "Sedang Tayang" : status === "Finished Airing" ? "Sudah Tamat" : "Daftar Anime";

  return (
    <>
      <SectionTitle title={title} />
      <div className="no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {ORDERS.map((o) => <Link key={o.v} href={qs({ order: o.v })} className={chip(o.v === order)}>{o.l}</Link>)}
      </div>
      <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Link href={qs({ status: undefined, type: undefined })} className={chip(!status && !type)}>Semua</Link>
        <Link href={qs({ status: "Currently Airing" })} className={chip(status === "Currently Airing")}>Tayang</Link>
        <Link href={qs({ status: "Finished Airing" })} className={chip(status === "Finished Airing")}>Tamat</Link>
        {TYPES.map((t) => <Link key={t} href={qs({ type: t })} className={chip(type === t)}>{t}</Link>)}
      </div>
      <CardGrid items={items} />
      <Pager page={page} hasNext={data.hasNext} make={(p) => `${qs({})}&page=${p}`} />
    </>
  );
}
