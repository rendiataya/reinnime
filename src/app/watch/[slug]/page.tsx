import Link from "next/link";
import { Suspense } from "react";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Heart, List } from "lucide-react";
import { cleanSlug, findAltEpisode, getEpisode, isAlt, parseEpisodeSlug, parseTriedParam, sourceOf, type SourceId } from "@/lib/scraper";
import { getMe, publicMe } from "@/lib/me";
import { getCatalog, getComments, getLikes } from "@/lib/db";
import Player from "@/components/Player";
import Downloads from "@/components/Downloads";
import Comments from "@/components/Comments";
import WatchTracker from "@/components/WatchTracker";
import { LikeButton, ShareButton } from "@/components/Actions";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ alt?: string; tried?: string }> };

/** Same episode on the fallback source, using the episode title (or the slug) to match. */
async function altEpisodeFor(slug: string, title: string | undefined, after: SourceId, tried: SourceId[]) {
  const fromTitle = title?.match(/^(.*?)\s+Episode\s+([\d.]+)/i);
  const q = fromTitle ? { title: fromTitle[1], number: fromTitle[2] } : parseEpisodeSlug(slug);
  return q ? findAltEpisode(q.title, q.number, after, tried).catch(() => null) : null;
}

export async function generateMetadata({ params }: P) {
  const slug = cleanSlug((await params).slug);
  const e = await getEpisode(slug).catch(() => null);
  if (!e) return { title: "Nonton" };
  const title = `Nonton ${e.title} Sub Indo`;
  const description = `Streaming dan download ${e.title} subtitle Indonesia kualitas 360p, 480p, 720p, 1080p gratis di ReinNime.`;
  return {
    title,
    description,
    alternates: { canonical: `/watch/${slug}` },
    openGraph: { type: "video.episode", title, description, url: `/watch/${slug}` },
  };
}

/**
 * Only the scraped episode data blocks the first paint. Likes and comments stream in
 * afterwards (Suspense), server health checks run client-side, and the next/prev
 * episodes are pre-fetched into the cache after the response is sent.
 */
export default async function WatchPage({ params, searchParams }: P) {
  const slug = cleanSlug((await params).slug);
  const { alt, tried: triedRaw } = await searchParams;
  const tried = parseTriedParam(triedRaw);
  const ep = await getEpisode(slug).catch(() => null);

  // Fallback: the primary source doesn't have it / is down / has no players, or the user asked
  // for another source (?alt=1) → jump to the same episode on the next source in the chain.
  // `tried` carries the sources already visited so a failing pair can't redirect-loop.
  const src = sourceOf(slug);
  if (src !== "op" && (!ep || ep.servers.length === 0 || alt)) {
    const altSlug = await altEpisodeFor(slug, ep?.title, src, tried);
    if (altSlug) redirect(`/watch/${altSlug}?tried=${[...tried, src].join(",")}`);
  }
  if (!ep) notFound();

  after(async () => {
    // Kuronime lookups spend a rate-limited API budget: only the next episode is warmed there
    const warm = src === "kn" ? [ep.next] : [ep.next, ep.prev];
    await Promise.allSettled(warm.filter(Boolean).map((s) => getEpisode(s as string)));
  });

  const target = `ep:${slug}`;
  const nav = "surface bordered flex items-center gap-1 rounded-full border px-4 py-2 text-sm font-medium hover:border-brand-500 hover:text-brand-500";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Suspense fallback={null}><Tracker ep={{ slug, animeSlug: ep.animeSlug, title: ep.title }} /></Suspense>
      {/* if every server fails, the player silently moves to the same episode on the other source */}
      <Player servers={ep.servers} altHref={src === "op" || alt ? undefined : `/watch/${encodeURIComponent(slug)}?alt=1&tried=${[...tried, src].join(",")}`} />
      <div>
        <h1 className="text-xl font-extrabold md:text-2xl">{ep.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Downloads groups={ep.downloads} />
          <Suspense fallback={<span className="surface bordered muted flex items-center gap-2 rounded-full border px-4 py-2 text-sm"><Heart size={17} /> …</span>}>
            <Like target={target} animeSlug={ep.animeSlug} />
          </Suspense>
          <ShareButton title={ep.title} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        {ep.prev ? <Link href={`/watch/${ep.prev}`} className={nav}><ChevronLeft size={16} /> Prev</Link> : <span />}
        {ep.animeSlug && <Link href={`/anime/${ep.animeSlug}`} className={nav}><List size={16} /> Semua Episode</Link>}
        {ep.next ? <Link href={`/watch/${ep.next}`} className={nav}>Next <ChevronRight size={16} /></Link> : <span />}
      </div>
      <Suspense fallback={<div className="surface bordered h-40 animate-pulse rounded-2xl border" />}>
        <CommentsSection target={target} />
      </Suspense>
    </div>
  );
}

async function Tracker({ ep }: { ep: { slug: string; animeSlug?: string; title: string } }) {
  return (await getMe()) ? <WatchTracker ep={ep} /> : null;
}

async function Like({ target, animeSlug }: { target: string; animeSlug?: string }) {
  const me = await getMe();
  const likes = await getLikes(target, me?.email);
  return <LikeButton target={target} count={likes.count} liked={likes.liked} authed={!!me} meta={{ animeSlug }} />;
}

async function CommentsSection({ target }: { target: string }) {
  const me = await getMe();
  const [comments, catalog] = await Promise.all([getComments(target, me?.uid), getCatalog()]);
  return <Comments target={target} initial={comments} me={publicMe(me)} catalog={catalog} />;
}
