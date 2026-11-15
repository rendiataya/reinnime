import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, List } from "lucide-react";
import { getEpisode, isEmbedAlive } from "@/lib/scraper";
import { getMe, publicMe } from "@/lib/me";
import { getComments, getLikes } from "@/lib/db";
import Player from "@/components/Player";
import Downloads from "@/components/Downloads";
import Comments from "@/components/Comments";
import WatchTracker from "@/components/WatchTracker";
import { LikeButton, ShareButton } from "@/components/Actions";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P) {
  const e = await getEpisode((await params).slug).catch(() => null);
  return { title: e?.title || "Nonton" };
}

export default async function WatchPage({ params }: P) {
  const { slug } = await params;
  const [ep, me] = await Promise.all([getEpisode(slug), getMe()]);
  if (!ep) notFound();
  const email = me?.email;
  const target = `ep:${slug}`;
  const [likes, comments, alive] = await Promise.all([
    getLikes(target, email),
    getComments(target),
    Promise.all(ep.servers.map((s) => isEmbedAlive(s.url))),
  ]);
  const servers = ep.servers.map((s, i) => ({ ...s, alive: alive[i] }));
  const nav = "surface bordered flex items-center gap-1 rounded-full border px-4 py-2 text-sm font-medium hover:border-brand-500 hover:text-brand-500";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {me && <WatchTracker />}
      <Player servers={servers} />
      <div>
        <h1 className="text-xl font-extrabold md:text-2xl">{ep.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Downloads groups={ep.downloads} />
          <LikeButton target={target} count={likes.count} liked={likes.liked} authed={!!email} meta={{ animeSlug: ep.animeSlug }} />
          <ShareButton title={ep.title} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        {ep.prev ? <Link href={`/watch/${ep.prev}`} className={nav}><ChevronLeft size={16} /> Prev</Link> : <span />}
        {ep.animeSlug && <Link href={`/anime/${ep.animeSlug}`} className={nav}><List size={16} /> Semua Episode</Link>}
        {ep.next ? <Link href={`/watch/${ep.next}`} className={nav}>Next <ChevronRight size={16} /></Link> : <span />}
      </div>
      <Comments target={target} initial={comments} me={publicMe(me)} />
    </div>
  );
}
