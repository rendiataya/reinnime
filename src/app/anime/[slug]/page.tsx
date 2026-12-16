import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Star, Package, Play } from "lucide-react";
import { after } from "next/server";
import { cleanSlug, episodeThumbs, findAltAnime, getAnime, getEpisode, isAlt, parseTriedParam, sourceOf, type Episode } from "@/lib/scraper";
import { getMe, publicMe } from "@/lib/me";
import {
  DONE_RATIO, EP_SECONDS, getAnimeProgress, getCatalog, getComments, getHistoryEntry, getLikes, inWatchlist, isFavorite,
} from "@/lib/db";
import { FavoriteButton, LikeButton, ShareButton, WatchlistButton } from "@/components/Actions";
import Comments from "@/components/Comments";
import Synopsis from "@/components/Synopsis";
import RangeTabs from "@/components/RangeTabs";
import { SITE_URL } from "@/lib/site";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ eps?: string; tried?: string }> };

const RANGE = 100;

/** Split episodes into 1–100, 101–200, … by episode number (unnumbered ones go to "Lainnya"). */
function episodeRanges(episodes: Episode[]) {
  const map = new Map<string, Episode[]>();
  for (const e of episodes) {
    const n = Math.floor(Number(e.number));
    const key = n > 0 ? String(Math.ceil(n / RANGE)) : "x";
    map.set(key, [...(map.get(key) || []), e]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === "x" ? 1 : b === "x" ? -1 : Number(a) - Number(b)))
    .map(([key, eps]) => ({
      key,
      eps,
      label: key === "x" ? "Lainnya" : `${(Number(key) - 1) * RANGE + 1}–${Number(key) * RANGE}`,
    }));
}

export async function generateMetadata({ params }: P) {
  const slug = cleanSlug((await params).slug);
  const a = await getAnime(slug).catch(() => null);
  if (!a) return { title: "Anime" };
  const title = `Nonton ${a.title} Sub Indo`;
  const description =
    (a.synopsis ? `${a.synopsis.slice(0, 120).trim()}… ` : "") +
    `Streaming & download ${a.title} subtitle Indonesia gratis di ReinNime.`;
  return {
    title,
    description,
    keywords: [a.title, `${a.title} sub indo`, `nonton ${a.title}`, `download ${a.title}`, ...a.genres.map((g) => g.name)],
    alternates: { canonical: `/anime/${slug}` },
    openGraph: { type: "video.tv_show", title, description, url: `/anime/${slug}`, images: a.image ? [{ url: a.image }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: a.image ? [a.image] : undefined },
  };
}

export default async function AnimePage({ params, searchParams }: P) {
  const slug = cleanSlug((await params).slug);
  const { eps, tried: triedRaw } = await searchParams;
  const tried = parseTriedParam(triedRaw);
  const [a, me] = await Promise.all([getAnime(slug).catch(() => null), getMe()]);
  const src = sourceOf(slug);
  if (!a) {
    // not on the primary source (or it's down) → try the next source in the chain by title.
    // `tried` (sources already visited in this redirect chain) prevents a redirect loop.
    const title = slug.replace(/^(kn|od|op|yl)--/, "").replace(/~e~.*$/, "").replace(/~/g, "").replace(/-(sub|subtitle)-indo(nesia)?$/i, "").replace(/-/g, " ");
    const alt = src === "op" ? null : await findAltAnime(title, src, tried).catch(() => null);
    if (alt) redirect(`/anime/${alt.slug}?tried=${[...tried, src].join(",")}`);
    notFound();
  }
  // warm the cache for the episodes people usually click next (Kuronime costs API quota, so
  // only its newest episode is warmed; the other sources are cheap)
  after(async () => {
    const picks = (src === "kn" ? a.episodes.slice(0, 1) : [...a.episodes.slice(0, 2), a.episodes[a.episodes.length - 1]]).filter(Boolean);
    await Promise.allSettled(picks.map((e) => getEpisode(e.slug)));
  });
  const email = me?.email;
  const target = `anime:${slug}`;
  const ranges = episodeRanges(a.episodes);
  // default: the range holding the newest episode
  const newestKey = ranges.find((r) => r.eps.includes(a.episodes[0]))?.key;
  const active = ranges.find((r) => r.key === eps) || ranges.find((r) => r.key === newestKey) || { key: "", eps: [], label: "" };
  const shown = [...active.eps].sort((x, y) => (Number(y.number) || 0) - (Number(x.number) || 0));
  const [likes, comments, saved, thumbs, catalog, fav] = await Promise.all([
    getLikes(target, email),
    getComments(target, me?.uid),
    email ? inWatchlist(email, slug) : false,
    episodeThumbs(isAlt(slug) ? [] : shown.map((e) => e.slug)).catch(() => ({}) as Record<string, string>),
    getCatalog(),
    me ? isFavorite(me.uid, slug) : false,
  ]);
  const first = a.episodes[a.episodes.length - 1];
  // the viewer's own progress on this series (seconds watched per episode)
  const [progress, histEntry] = me
    ? await Promise.all([getAnimeProgress(me.uid, slug).catch(() => ({}) as Record<string, number>), getHistoryEntry(me.uid, slug).catch(() => null)])
    : [{} as Record<string, number>, null];
  const lastEp = histEntry?.lastEp;
  const doneSec = EP_SECONDS * DONE_RATIO;
  const pctOf = (sec: number) => Math.max(4, Math.min(100, Math.round((sec / EP_SECONDS) * 100)));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TVSeries",
    name: a.title,
    url: `${SITE_URL}/anime/${slug}`,
    image: a.image || undefined,
    description: a.synopsis || undefined,
    genre: a.genres.map((g) => g.name),
    numberOfEpisodes: a.episodes.length || undefined,
    inLanguage: "ja",
  };

  return (
    <div className="space-y-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="relative overflow-hidden rounded-3xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.image} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
        <div className="relative flex flex-col gap-5 sm:items-start bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/70 to-transparent p-5 sm:flex-row md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.image} alt={a.title} referrerPolicy="no-referrer" className="mx-auto aspect-[3/4] h-auto w-40 shrink-0 self-center rounded-2xl object-cover shadow-2xl sm:mx-0 sm:self-start md:w-52" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold md:text-3xl">{a.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              {a.score && (
                <span className="flex items-center gap-1 font-semibold"><Star size={15} className="fill-yellow-400 text-yellow-400" />{a.score}</span>
              )}
              {a.genres.map((g) => (
                <Link key={g.slug} href={`/genre/${g.slug}`} className="surface-2 rounded-full px-3 py-0.5 text-xs hover:text-brand-500">{g.name}</Link>
              ))}
            </div>
            <Synopsis text={a.synopsis} />
            <div className="mt-4 flex flex-wrap gap-2">
              {lastEp ? (
                <Link href={`/watch/${lastEp.slug}`} className="flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2 text-sm font-bold text-white hover:bg-brand-600">
                  <Play size={16} fill="currentColor" /> Lanjut Ep {lastEp.number || "?"}
                </Link>
              ) : first && (
                <Link href={`/watch/${first.slug}`} className="flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2 text-sm font-bold text-white hover:bg-brand-600">
                  <Play size={16} fill="currentColor" /> Tonton Ep {first.number || 1}
                </Link>
              )}
              <FavoriteButton item={{ slug, title: a.title, image: a.image }} on={fav} authed={!!email} />
              <WatchlistButton item={{ slug, title: a.title, image: a.image }} saved={saved} authed={!!email} />
              <LikeButton target={target} count={likes.count} liked={likes.liked} authed={!!email} meta={{ title: a.title, image: a.image }} />
              <ShareButton title={a.title} />
              {a.batch && (
                <Link href={`/batch/${a.batch}`} className="surface bordered flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:border-brand-500">
                  <Package size={17} /> Download Batch
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="surface bordered min-w-0 rounded-2xl border p-3 sm:p-4 md:p-5 lg:col-span-2">
          <h2 className="mb-3 text-lg font-bold">Daftar Episode ({a.episodes.length})</h2>
          {ranges.length > 1 && (
            <RangeTabs
              ranges={ranges.map((r) => ({ key: r.key, label: r.label }))}
              active={active.key}
              hrefOf={`/anime/${slug}?eps=`}
            />
          )}
          <div className="grid max-h-[560px] min-w-0 grid-cols-1 gap-2 overflow-y-auto overflow-x-hidden pr-1 sm:grid-cols-2">
            {shown.map((e) => (
              <Link key={e.slug} href={`/watch/${e.slug}`} className="surface-2 group flex items-center gap-3 rounded-xl p-2 hover:ring-1 hover:ring-brand-500">
                <div className="relative aspect-video w-[42%] max-w-28 shrink-0 overflow-hidden rounded-lg bg-black/20 sm:w-32 sm:max-w-32">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbs[e.slug] || e.image || a.image} alt="" loading="lazy" referrerPolicy="no-referrer" className={`h-full w-full object-cover transition group-hover:scale-105 ${thumbs[e.slug] || e.image ? "" : "opacity-60 blur-[1px]"}`} />
                  <span className="absolute bottom-1 left-1 rounded bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white">EP {e.number || "?"}</span>
                  {progress[e.slug] !== undefined && (
                    <>
                      {progress[e.slug] >= doneSec && (
                        <span className="absolute right-1 top-1 rounded bg-emerald-500 px-1 py-0.5 text-[9px] font-bold text-white">✓ Ditonton</span>
                      )}
                      <span className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
                        <span
                          className={`block h-full ${progress[e.slug] >= doneSec ? "bg-emerald-500" : "bg-brand-500"}`}
                          style={{ width: `${pctOf(progress[e.slug])}%` }}
                        />
                      </span>
                    </>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-[13px] font-medium sm:text-sm group-hover:text-brand-500">
                    {e.title.replace(a.title, "").trim() || e.title}
                  </p>
                  <p className="muted mt-0.5 text-xs">{e.date}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
        {a.info.length > 0 && (
          <section className="surface bordered h-fit min-w-0 rounded-2xl border p-4 md:p-5">
            <h2 className="mb-3 text-lg font-bold">Informasi</h2>
            <dl className="space-y-2 text-sm">
              {a.info.map((i) => (
                <div key={i.label} className="flex gap-3">
                  <dt className="muted w-28 shrink-0">{i.label}</dt>
                  <dd className="min-w-0 break-words font-medium">{i.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      <Comments target={target} initial={comments} me={publicMe(me)} catalog={catalog} />
    </div>
  );
}
