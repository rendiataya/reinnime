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
    const title = slug.replace(/^(kn|od|op|yl)--/, "").replace(/~e~.*$/, "").replace(/~/g, "").replace(/-(sub|subtitle)-indo(nesia)?$/i, "").replace(/-/g, " ");
    const alt = src === "op" ? null : await findAltAnime(title, src, tried).catch(() => null);
    if (alt) redirect(`/anime/${alt.slug}?tried=${[...tried, src].join(",")}`);
    notFound();
  }
  after(async () => {
    const picks = (src === "kn" ? a.episodes.slice(0, 1) : [...a.episodes.slice(0, 2), a.episodes[a.episodes.length - 1]]).filter(Boolean);
    await Promise.allSettled(picks.map((e) => getEpisode(e.slug)));
  });

  const email = me?.email;
  const target = `anime:${slug}`;
  const ranges = episodeRanges(a.episodes);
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
    <div className="space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Original Sticky Left Series Dossier + Right Editorial Episode Index */}
      <div className="grid min-w-0 grid-cols-1 gap-7 lg:grid-cols-12 lg:items-start">
        {/* Left Sticky Dossier */}
        <aside className="surface rounded-xl p-4 lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3">
          <div className="flex flex-col gap-4 sm:flex-row lg:flex-col">
            <div className="surface-2 mx-auto aspect-[3/4] w-44 shrink-0 overflow-hidden rounded-lg sm:mx-0 lg:w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.image} alt={a.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            </div>

            <div className="flex flex-1 flex-col gap-2.5">
              {lastEp ? (
                <Link
                  href={`/watch/${lastEp.slug}`}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-brand-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-600"
                >
                  <Play size={15} fill="currentColor" /> Lanjut Ep {lastEp.number || "?"}
                </Link>
              ) : (
                first && (
                  <Link
                    href={`/watch/${first.slug}`}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-brand-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-600"
                  >
                    <Play size={15} fill="currentColor" /> Tonton Ep {first.number || 1}
                  </Link>
                )
              )}

              <div className="flex flex-wrap gap-2">
                <WatchlistButton item={{ slug, title: a.title, image: a.image }} saved={saved} authed={!!email} />
                <FavoriteButton item={{ slug, title: a.title, image: a.image }} on={fav} authed={!!email} />
                <LikeButton target={target} count={likes.count} liked={likes.liked} authed={!!email} meta={{ title: a.title, image: a.image }} />
                <ShareButton title={a.title} />
              </div>

              {a.batch && (
                <Link
                  href={`/batch/${a.batch}`}
                  className="surface-2 flex w-full items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition hover:surface-3"
                >
                  <Package size={15} /> Download Batch
                </Link>
              )}
            </div>
          </div>

          {/* 2-Column Compact Specs */}
          {(a.score || a.info.length > 0) && (
            <div className="mt-5 pt-4">
              <p className="muted mb-3 text-[10px] font-bold uppercase tracking-[0.14em]">Spesifikasi</p>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                {a.score && (
                  <div>
                    <dt className="muted text-[10px] font-medium">Skor</dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-bold text-amber-400">
                      <Star size={12} className="fill-amber-400 text-amber-400" />
                      {a.score}
                    </dd>
                  </div>
                )}
                {a.info.map((i) => (
                  <div key={i.label} className="min-w-0">
                    <dt className="muted text-[10px] font-medium">{i.label}</dt>
                    <dd className="mt-0.5 break-words font-semibold">{i.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </aside>

        {/* Right Fluid Editorial Column */}
        <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
          <header>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-500">
              Katalog Anime · Sub Indo
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight md:text-4xl">{a.title}</h1>
            {a.genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {a.genres.map((g) => (
                  <Link
                    key={g.slug}
                    href={`/genre/${g.slug}`}
                    className="surface rounded-md px-3 py-1 text-xs font-semibold transition hover:bg-brand-500 hover:text-white"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            )}
            <Synopsis text={a.synopsis} />
          </header>

          {/* Compact 2-Column Episode Index */}
          <section className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight">
                Daftar Episode <span className="muted text-sm font-semibold">({a.episodes.length})</span>
              </h2>
            </div>

            {ranges.length > 1 && (
              <RangeTabs
                ranges={ranges.map((r) => ({ key: r.key, label: r.label }))}
                active={active.key}
                hrefOf={`/anime/${slug}?eps=`}
              />
            )}

            <div className="grid max-h-[640px] min-w-0 grid-cols-1 gap-2.5 overflow-y-auto overflow-x-hidden pr-1 sm:grid-cols-2">
              {shown.map((e) => {
                const sec = progress[e.slug];
                const isDone = sec !== undefined && sec >= doneSec;
                return (
                  <Link
                    key={e.slug}
                    href={`/watch/${e.slug}`}
                    className="surface group flex items-center gap-3 rounded-lg p-2 transition hover:surface-2"
                  >
                    <div className="surface-2 relative aspect-video w-[40%] max-w-28 shrink-0 overflow-hidden rounded-md sm:w-32 sm:max-w-32">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbs[e.slug] || e.image || a.image}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${
                          thumbs[e.slug] || e.image ? "" : "opacity-60 blur-[1px]"
                        }`}
                      />
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        EP {e.number || "?"}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`line-clamp-1 text-[13px] font-semibold transition group-hover:text-brand-500 sm:text-sm ${isDone ? "muted" : ""}`}>
                        {e.title.replace(a.title, "").trim() || e.title}
                      </p>
                      <p className={`mt-0.5 text-[11px] font-medium ${isDone ? "text-emerald-400" : "muted"}`}>
                        {isDone ? "Sudah ditonton" : e.date || "Sub Indo"}
                      </p>
                      <div className="surface-3 mt-2 h-[3px] w-full overflow-hidden rounded-full">
                        {sec !== undefined && (
                          <div
                            className={`h-full ${isDone ? "bg-emerald-400" : "bg-brand-500"}`}
                            style={{ width: `${pctOf(sec)}%` }}
                          />
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <Comments target={target} initial={comments} me={publicMe(me)} catalog={catalog} />
        </div>
      </div>
    </div>
  );
}
