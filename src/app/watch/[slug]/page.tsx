import Link from "next/link";
import { Suspense } from "react";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Heart, List, Play } from "lucide-react";
import { cleanSlug, findAltEpisode, getAnime, getEpisode, parseEpisodeSlug, parseTriedParam, sourceOf, type SourceId } from "@/lib/scraper";
import { getMediaServers } from "@/lib/media";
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
 * Only the scraped episode data blocks the first paint. The horizontal episode filmstrip,
 * likes, and comments stream in afterwards (Suspense), and next/prev episodes are warmed.
 */
export default async function WatchPage({ params, searchParams }: P) {
  const slug = cleanSlug((await params).slug);
  const { alt, tried: triedRaw } = await searchParams;
  const tried = parseTriedParam(triedRaw);
  const ep = await getEpisode(slug).catch(() => null);

  // Local VPS videos (/srv/reinnime-media) are always checked and offered first
  const localServers = ep ? await getMediaServers(ep.animeSlug, slug, ep.title).catch(() => []) : [];
  const allServers = ep ? [...localServers, ...ep.servers] : [];

  // Fallback: the primary source doesn't have it / is down / has no players, or the user asked
  // for another source (?alt=1) → jump to the same episode on the next source in the chain.
  const src = sourceOf(slug);
  if (src !== "op" && (!ep || allServers.length === 0 || alt)) {
    const altSlug = await altEpisodeFor(slug, ep?.title, src, tried);
    if (altSlug) redirect(`/watch/${altSlug}?tried=${[...tried, src].join(",")}`);
  }
  if (!ep) notFound();

  after(async () => {
    const warm = src === "kn" ? [ep.next] : [ep.next, ep.prev];
    await Promise.allSettled(warm.filter(Boolean).map((s) => getEpisode(s as string)));
  });

  const target = `ep:${slug}`;
  const navBtn = "surface flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition hover:surface-2 hover:text-brand-500";

  return (
    <div className="mx-auto max-w-[1220px] space-y-5">
      <Suspense fallback={null}><Tracker ep={{ slug, animeSlug: ep.animeSlug, title: ep.title }} /></Suspense>

      {/* Minimal Cinema Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-3">
          {ep.animeSlug && (
            <Link href={`/anime/${ep.animeSlug}`} className="muted flex shrink-0 items-center gap-1.5 font-semibold transition hover:text-[var(--text)]">
              <ArrowLeft size={14} /> Kembali ke Detail
            </Link>
          )}
          <span className="muted hidden sm:inline">/</span>
          <span className="truncate font-bold">{ep.title}</span>
        </div>
      </div>

      {/* Centered Cinema Player Stage */}
      <div className="mx-auto max-w-[1080px]">
        <Player
          servers={allServers}
          altHref={src === "op" || alt ? undefined : `/watch/${encodeURIComponent(slug)}?alt=1&tried=${[...tried, src].join(",")}`}
        />
      </div>

      {/* Horizontal Episode Filmstrip (streams in after player) */}
      {ep.animeSlug && (
        <Suspense fallback={<div className="surface h-24 animate-pulse rounded-lg" />}>
          <EpisodeFilmstrip animeSlug={ep.animeSlug} currentSlug={slug} />
        </Suspense>
      )}

      {/* Bottom 2-Column Split: Meta + Comments (Left) & Next-Up Companion Card (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight md:text-2xl">{ep.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {ep.prev && (
                <Link href={`/watch/${ep.prev}`} className={navBtn}>
                  <ChevronLeft size={15} /> Prev
                </Link>
              )}
              {ep.next && (
                <Link
                  href={`/watch/${ep.next}`}
                  className="flex items-center gap-1.5 rounded-md bg-brand-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-600"
                >
                  Next <ChevronRight size={15} />
                </Link>
              )}
              {ep.animeSlug && (
                <Link href={`/anime/${ep.animeSlug}`} className={navBtn}>
                  <List size={14} /> Semua Episode
                </Link>
              )}
              <Downloads groups={ep.downloads} />
              <Suspense fallback={<span className="surface muted flex items-center gap-2 rounded-md px-3.5 py-2 text-xs"><Heart size={15} /> …</span>}>
                <Like target={target} animeSlug={ep.animeSlug} />
              </Suspense>
              <ShareButton title={ep.title} />
            </div>
          </div>

          <Suspense fallback={<div className="surface h-40 animate-pulse rounded-lg" />}>
            <CommentsSection target={target} />
          </Suspense>
        </div>

        {/* Right Companion Column: Next-Up Card */}
        <aside className="space-y-4 lg:col-span-4">
          {ep.next && (
            <Suspense fallback={<div className="surface h-44 animate-pulse rounded-lg" />}>
              <NextUpCard nextSlug={ep.next} animeSlug={ep.animeSlug} />
            </Suspense>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Horizontal scrollable episode filmstrip directly under the cinema player. */
async function EpisodeFilmstrip({ animeSlug, currentSlug }: { animeSlug: string; currentSlug: string }) {
  const anime = await getAnime(animeSlug).catch(() => null);
  if (!anime?.episodes.length) return null;

  // Center the strip around the current episode (up to 18 episodes for fast scanning)
  const list = [...anime.episodes].reverse();
  const idx = list.findIndex((e) => e.slug === currentSlug);
  const start = idx >= 0 ? Math.max(0, idx - 3) : 0;
  const slice = list.slice(start, start + 18);

  return (
    <section className="surface rounded-lg p-3">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="muted text-[10px] font-bold uppercase tracking-[0.14em]">
          Episode · {anime.episodes.length} total
        </span>
        <Link href={`/anime/${animeSlug}`} className="text-[11px] font-semibold text-brand-500 hover:underline">
          Lihat semua →
        </Link>
      </div>
      <div className="no-scrollbar h-scroll flex gap-2.5">
        {slice.map((e) => {
          const active = e.slug === currentSlug;
          return (
            <Link
              key={e.slug}
              href={`/watch/${e.slug}`}
              className={`group flex w-44 shrink-0 items-center gap-2.5 rounded-md p-1.5 transition ${
                active ? "bg-brand-500/15 ring-1 ring-brand-500/40" : "surface-2 hover:surface-3"
              }`}
            >
              <div className="surface-3 relative h-12 w-20 shrink-0 overflow-hidden rounded">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={e.image || anime.image}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                {active && (
                  <span className="absolute inset-0 grid place-items-center bg-black/50 text-brand-500">
                    <Play size={14} fill="currentColor" />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-extrabold ${active ? "text-brand-500" : ""}`}>
                  EP {e.number || "?"}
                </p>
                <p className="muted mt-0.5 truncate text-[10px]">
                  {active ? "Sedang diputar" : e.date || "Sub Indo"}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

async function NextUpCard({ nextSlug, animeSlug }: { nextSlug: string; animeSlug?: string }) {
  const [nextEp, anime] = await Promise.all([
    getEpisode(nextSlug).catch(() => null),
    animeSlug ? getAnime(animeSlug).catch(() => null) : null,
  ]);
  const epMeta = anime?.episodes.find((e) => e.slug === nextSlug);
  const thumb = epMeta?.image || anime?.image;

  return (
    <Link href={`/watch/${nextSlug}`} className="surface group block rounded-lg p-4 transition hover:surface-2">
      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-500">Berikutnya</span>
      {thumb && (
        <div className="surface-2 relative mt-2.5 aspect-video overflow-hidden rounded-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumb} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
          {epMeta?.number && (
            <span className="absolute bottom-2 left-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
              EP {epMeta.number}
            </span>
          )}
        </div>
      )}
      <p className="mt-2.5 line-clamp-2 text-sm font-bold transition group-hover:text-brand-500">
        {nextEp?.title || epMeta?.title || "Episode Berikutnya"}
      </p>
      <p className="muted mt-1 text-xs">Klik untuk lanjut menonton · HD</p>
    </Link>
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
