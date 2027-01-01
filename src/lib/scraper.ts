import "server-only";
import * as cheerio from "cheerio";
import crypto from "node:crypto";
import https from "node:https";
import { unstable_cache } from "next/cache";

export const BASE = (process.env.SAMEHADAKU_BASE || "https://samehadaku.casa").replace(/\/$/, "");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";

export type Card = {
  slug: string;
  title: string;
  image: string;
  kind: "anime" | "episode" | "batch";
  episode?: string;
  type?: string;
  score?: string;
  status?: string;
  animeSlug?: string;
  likes?: number;
};
export type Paged<T> = { items: T[]; page: number; hasNext: boolean };
export type Episode = { slug: string; title: string; number: string; date: string; image?: string };
export type DownloadGroup = {
  format: string;
  qualities: { quality: string; links: { host: string; url: string }[] }[];
};
export type AnimeDetail = {
  slug: string;
  title: string;
  image: string;
  synopsis: string;
  score: string;
  genres: { slug: string; name: string }[];
  info: { label: string; value: string }[];
  episodes: Episode[];
  batch?: string;
};
export type EpisodeDetail = {
  slug: string;
  title: string;
  animeSlug?: string;
  prev?: string;
  next?: string;
  servers: { name: string; url: string; resolution: string; kind?: "iframe" | "mp4"; subtitle?: string }[];
  downloads: DownloadGroup[];
};
export type BatchDetail = { slug: string; title: string; image: string; downloads: DownloadGroup[] };

type $T = cheerio.CheerioAPI;

/**
 * Uses node:https instead of global fetch: Cloudflare on the source site challenges
 * undici's (fetch) TLS/HTTP fingerprint but lets the classic https client through.
 */
function httpGet(
  url: string,
  redirects = 3,
  timeout = 15000,
): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "id,en;q=0.8" }, timeout },
      (res) => {
        const loc = res.headers.location;
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && loc && redirects > 0) {
          res.resume();
          return resolve(httpGet(new URL(loc, url).toString(), redirects - 1, timeout));
        }
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () =>
          resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }),
        );
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

/** Where a short-link redirects to (one hop, body not downloaded). Cached for a day. */
const resolveRedirect = (url: string) =>
  unstable_cache(
    () =>
      new Promise<string | null>((resolve) => {
        const req = https.get(url, { headers: { "User-Agent": UA }, timeout: 8000 }, (res) => {
          res.resume();
          const loc = res.headers.location;
          resolve(res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && loc ? new URL(loc, url).toString() : null);
        });
        req.on("timeout", () => req.destroy());
        req.on("error", () => resolve(null));
      }),
    ["redirect", url],
    { revalidate: 86400 },
  )();

/** mega.nz/file/<id>#<key> (or the old #!id!key form) → official embeddable player URL. */
function megaEmbed(u = ""): string | null {
  const m = u.match(/mega\.(?:nz|co\.nz)\/(?:file|embed)\/([A-Za-z0-9_-]+)#([A-Za-z0-9_-]+)/i) || u.match(/mega\.(?:nz|co\.nz)\/#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/i);
  return m ? `https://mega.nz/embed/${m[1]}#${m[2]}` : null;
}

/**
 * Is a public Mega file still available? Mega's public API answers {a:"g"} with an object
 * for live files and a negative error code for removed ones. Cached 6 hours.
 */
const megaAlive = (id: string) =>
  unstable_cache(
    async () => {
      try {
        const r = await fetch(`https://g.api.mega.co.nz/cs?id=${Date.now() % 1e9}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify([{ a: "g", p: id }]),
          signal: AbortSignal.timeout(8000),
          cache: "no-store",
        });
        const j = (await r.json()) as unknown[];
        return !(Array.isArray(j) && typeof j[0] === "number" && j[0] < 0);
      } catch {
        return true; // unknown → don't hide it
      }
    },
    ["mega-alive", id],
    { revalidate: 6 * 3600 },
  )();

/** Normalize download quality labels ("720p", "MP4HD" -> "720p", "FULLHD" -> "1080p"). */
function qualityRes(q: string): string | null {
  const m = q.match(/(\d{3,4})p/i);
  if (m) return `${m[1]}p`;
  if (/\b(full\s*hd|fhd)\b/i.test(q)) return "1080p";
  if (/\b(mp4\s*hd|hd)\b/i.test(q)) return "720p";
  if (/\bsd\b/i.test(q)) return "480p";
  return null;
}

/**
 * Player servers from Mega download links (one per resolution), via Mega's official embed.
 * Used for OtakuDesu episodes whose own player is missing or broken (mostly older series).
 */
async function megaServers(groups: DownloadGroup[]): Promise<EpisodeDetail["servers"]> {
  const out: EpisodeDetail["servers"] = [];
  const seen = new Set<string>();
  await Promise.all(
    groups.flatMap((g) =>
      /mkv|x265/i.test(g.format) ? [] : g.qualities.map(async (q) => {
        const res = qualityRes(q.quality);
        const link = q.links.find((l) => /mega/i.test(l.host) || megaEmbed(l.url));
        if (!res || !link || seen.has(res)) return;
        seen.add(res);
        const target = megaEmbed(link.url) ? link.url : await resolveRedirect(link.url).catch(() => null);
        const embed = megaEmbed(target || "");
        const id = embed?.match(/embed\/([^#]+)/)?.[1];
        // skip files Mega has already removed ("File no longer accessible")
        if (embed && id && (await megaAlive(id))) out.push({ name: `Mega ${res}`, url: embed, resolution: res, kind: "iframe" });
      }),
    ),
  );
  return out;
}

const pixeldrainId = (u = "") => u.match(/pixeldrain\.(?:com|net)\/(?:u|api\/file|l)\/([A-Za-z0-9]{6,})/i)?.[1];

/** Is a Pixeldrain file still alive (not 404/410)? Cached 6 hours via lightweight HEAD. */
const pixeldrainAlive = (id: string) =>
  unstable_cache(
    async () => {
      try {
        const r = await fetch(`https://pixeldrain.com/api/file/${id}`, {
          method: "HEAD",
          headers: { "User-Agent": UA },
          signal: AbortSignal.timeout(5000),
          cache: "no-store",
        });
        return r.status !== 404 && r.status !== 410 && r.status < 500;
      } catch {
        return true; // unknown/timeout -> keep
      }
    },
    ["pd-alive", id],
    { revalidate: 6 * 3600 },
  )();

/**
 * Extra direct-video servers built from the episode's Pixeldrain download links (MP4 only):
 * pixeldrain.com/api/file/<id> is a plain video file the native <video> player can stream,
 * one server per resolution. Short links (OtakuDesu's link.desustream.com) are resolved first.
 */
async function pixeldrainServers(groups: DownloadGroup[]): Promise<EpisodeDetail["servers"]> {
  const out: EpisodeDetail["servers"] = [];
  const seen = new Set<string>();
  const jobs: Promise<void>[] = [];
  for (const g of groups) {
    if (!/mp4/i.test(g.format)) continue; // browsers can't reliably play MKV/x265
    for (const q of g.qualities) {
      const res = qualityRes(q.quality);
      const link = q.links.find((l) => /pixel|pdrain/i.test(l.host) || pixeldrainId(l.url));
      if (!res || !link || seen.has(res)) continue;
      seen.add(res);
      jobs.push(
        (async () => {
          const target = pixeldrainId(link.url) ? link.url : await resolveRedirect(link.url).catch(() => null);
          const id = pixeldrainId(target || "");
          if (id && (await pixeldrainAlive(id))) {
            out.push({ name: `Pixeldrain ${res}`, url: `https://pixeldrain.com/api/file/${id}`, resolution: res, kind: "mp4" });
          }
        })(),
      );
    }
  }
  await Promise.all(jobs);
  return out;
}

const filedonId = (u = "") => u.match(/filedon\.co\/(?:view|embed)\/([A-Za-z0-9_-]{6,})/i)?.[1];

/**
 * Embed servers built from Filedon MP4 download links (filedon.co/view/<id> -> /embed/<id>).
 * Serves as a reliable HD fallback per resolution when Pixeldrain hits bandwidth limits.
 */
async function filedonServers(groups: DownloadGroup[]): Promise<EpisodeDetail["servers"]> {
  const out: EpisodeDetail["servers"] = [];
  const seen = new Set<string>();
  const jobs: Promise<void>[] = [];
  for (const g of groups) {
    if (!/mp4/i.test(g.format)) continue;
    for (const q of g.qualities) {
      const res = qualityRes(q.quality);
      const link = q.links.find((l) => /filedon/i.test(l.host) || filedonId(l.url));
      if (!res || !link || seen.has(res)) continue;
      seen.add(res);
      jobs.push(
        (async () => {
          const target = filedonId(link.url) ? link.url : await resolveRedirect(link.url).catch(() => null);
          const id = filedonId(target || "");
          if (id) out.push({ name: `Filedon ${res}`, url: `https://filedon.co/embed/${id}`, resolution: res, kind: "iframe" });
        })(),
      );
    }
  }
  await Promise.all(jobs);
  return out;
}

const fetchHtml = (url: string, revalidate: number) =>
  unstable_cache(
    async () => {
      const r = await httpGet(url);
      if (r.status === 404) return null;
      if (r.status !== 200) throw new Error(`Gagal mengambil ${url}: ${r.status}`);
      return r.body;
    },
    ["html", url],
    { revalidate },
  )();

async function load(path: string, revalidate = 600): Promise<$T | null> {
  const url = path.startsWith("http") ? path : BASE + path;
  const html = await fetchHtml(url, revalidate);
  return html ? cheerio.load(html) : null;
}

async function loadJson<T>(path: string, revalidate = 3600): Promise<T | null> {
  try {
    const body = await fetchHtml(BASE + path, revalidate);
    return body ? (JSON.parse(body) as T) : null;
  } catch {
    return null;
  }
}

const decode = (s: string) => cheerio.load(`<p>${s}</p>`)("p").text();

/**
 * Every episode of a series. Episodes are WP posts in a per-anime category, so we look up
 * the category from one known episode, then page through it 100 at a time (in parallel).
 */
async function allEpisodesOf(anyEpisodeSlug: string): Promise<Episode[] | null> {
  const post = await loadJson<{ categories: number[] }[]>(
    `/wp-json/wp/v2/posts?_fields=categories&slug=${encodeURIComponent(anyEpisodeSlug)}`,
    1800,
  );
  const cat = post?.[0]?.categories?.[0];
  if (!cat) return null;
  const info = await loadJson<{ count: number }>(`/wp-json/wp/v2/categories/${cat}?_fields=count`, 1800);
  const pages = Math.min(30, Math.ceil((info?.count || 0) / 100));
  if (!pages) return null;
  const chunks = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      loadJson<{ slug: string; title: { rendered: string }; date: string }[]>(
        `/wp-json/wp/v2/posts?categories=${cat}&per_page=100&page=${i + 1}&_fields=slug,title,date`,
        1800,
      ),
    ),
  );
  return chunks.flat().filter(Boolean).map((p) => {
    const title = clean(decode(p!.title.rendered));
    return {
      slug: p!.slug,
      title,
      number: title.match(/Episode\s*([\d.]+)/i)?.[1] || "",
      date: new Date(p!.date).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }),
    };
  });
}

/** Featured image per episode slug via the WordPress REST API (max 100 slugs per call). */
export async function episodeThumbs(slugs: string[]): Promise<Record<string, string>> {
  if (!slugs.length) return {};
  const posts = await loadJson<{ slug: string; featured_media: number }[]>(
    `/wp-json/wp/v2/posts?per_page=100&_fields=slug,featured_media&slug=${slugs.map(encodeURIComponent).join(",")}`,
  );
  const ids = (posts || []).map((p) => p.featured_media).filter(Boolean);
  if (!ids.length) return {};
  const media = await loadJson<{ id: number; source_url: string }[]>(
    `/wp-json/wp/v2/media?per_page=100&_fields=id,source_url&include=${ids.join(",")}`,
  );
  const byId = new Map((media || []).map((m) => [m.id, m.source_url]));
  return Object.fromEntries((posts || []).map((p) => [p.slug, byId.get(p.featured_media) || ""]));
}

const DEAD_RE = /file (was )?(not found|deleted|removed)|video (not found|unavailable|has been removed)|no longer available|404 not found|file is no longer/i;

/** True when response headers forbid third-party sites from embedding the URL in an iframe. */
function blocksIframe(headers: Record<string, string | string[] | undefined>): boolean {
  const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join("; ") : v || "");
  const xfo = str(headers["x-frame-options"]);
  if (/\b(deny|sameorigin)\b/i.test(xfo)) return true;
  const csp = str(headers["content-security-policy"]);
  const fa = csp.match(/frame-ancestors\s+([^;]+)/i)?.[1]?.trim();
  if (fa && !fa.includes("*")) return true;
  return false;
}

/**
 * Server-side health check for an embed URL (cached 30 min). Returns false only when the
 * host clearly says the file is gone or refuses third-party framing; timeouts/unknowns
 * count as alive so we never hide a working server.
 */
export const isEmbedAlive = (url: string) =>
  /\.(mp4|m3u8|webm)(\?|$)/i.test(url) ? Promise.resolve(true) : // never download video files here
  unstable_cache(
    async () => {
      try {
        const megaId = url.match(/mega\.(?:nz|co\.nz)\/embed\/([A-Za-z0-9_-]+)/i)?.[1];
        if (megaId) return await megaAlive(megaId);
        const r = await httpGet(url, 3, 5000);
        if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 410) return false;
        if (r.status >= 500) return false;
        if (blocksIframe(r.headers)) return false;
        // stub pages (e.g. OtakuDesu's broken "Test Otakudesu - 360p" player) have no player at all
        if (r.body.length < 600 && !/<(video|iframe|script|object|embed)\b/i.test(r.body)) return false;
        // not an HTML page at all (e.g. Oploverz' broken embeds that just return a jQuery file)
        if (!/<(html|body|head|div|video|iframe|script)\b/i.test(r.body)) return false;
        return !DEAD_RE.test(r.body.slice(0, 20000));
      } catch {
        return true;
      }
    },
    ["embed-alive-v4", url],
    { revalidate: 1800 },
  )();

/** "Mega 480p" -> "480p"; names without a resolution are grouped as "Auto". */
export function resolutionOf(name: string) {
  return name.match(/(\d{3,4})p/i)?.[1] ? `${name.match(/(\d{3,4})p/i)![1]}p` : "Auto";
}

/** Decode percent-escapes once (some slugs contain symbols, e.g. "yuru-camp△-season-2"). */
export function cleanSlug(s = "") {
  try { return decodeURIComponent(s); } catch { return s; }
}

/**
 * Last path segment, decoded. Slugs are kept decoded everywhere and encoded exactly once
 * when requesting the source — double-encoding ("%e2" → "%25e2") caused 404s.
 */
function slugOf(href = "") {
  try {
    const p = new URL(href, BASE).pathname.split("/").filter(Boolean);
    return cleanSlug(p[p.length - 1] || "");
  } catch {
    return "";
  }
}
function kindOf(href = ""): Card["kind"] {
  if (href.includes("/anime/")) return "anime";
  if (href.includes("/batch/")) return "batch";
  return "episode";
}
const clean = (s?: string) => (s || "").replace(/\s+/g, " ").trim();
/** strip WordPress thumbnail size suffix (-300x170) to get full image */
const fullImg = (src = "") => src.replace(/-\d+x\d+(\.\w+)$/, "$1");
const hasNext = ($: $T) => $(".pagination .arrow_pag, a.next.page-numbers").length > 0;

function parseAnimepost($: $T): Card[] {
  return $("article.animepost")
    .map((_, el) => {
      const a = $(el).find(".animposx > a").first();
      const href = a.attr("href") || "";
      const kind = kindOf(href);
      const typeTxt = clean($(el).find(".content-thumb .type").first().text());
      const card: Card = {
        slug: slugOf(href),
        kind,
        title: clean(a.attr("title")) || clean($(el).find("h2").text()),
        image: $(el).find("img").attr("src") || "",
        type: kind === "anime" ? typeTxt : clean($(el).find(".type-badge").first().text()),
        episode: kind === "episode" ? typeTxt.replace(/^Eps\s*/i, "") : undefined,
        score: clean($(el).find(".score").first().text()).replace("★", "").trim() || undefined,
        status: clean($(el).find(".data .type").first().text()) || undefined,
      };
      return card;
    })
    .get()
    .filter((c) => c.slug);
}

function parseLatestLi($: $T): Card[] {
  return $('main li[itemtype="http://schema.org/CreativeWork"]')
    .map((_, el) => {
      const epA = $(el).find(".thumb a").first();
      const animeA = $(el).find(".entry-title a").first();
      const spans = $(el).find(".dtla > span");
      const card: Card = {
        slug: slugOf(epA.attr("href")),
        kind: "episode",
        title: clean(animeA.text()) || clean(epA.attr("title")),
        image: fullImg($(el).find("img").attr("src")),
        episode: clean(spans.first().text().replace(/Episode/i, "")),
        animeSlug: slugOf(animeA.attr("href")),
        status: clean(spans.last().text().replace(/Released on:/i, "")),
      };
      return card;
    })
    .get()
    .filter((c) => c.slug);
}

const empty = (page: number): Paged<Card> => ({ items: [], page, hasNext: false });

export async function getLatest(page = 1): Promise<Paged<Card>> {
  const $ = await load(page > 1 ? `/anime-terbaru/page/${page}/` : "/anime-terbaru/", 300);
  if (!$) return empty(page);
  return { items: parseLatestLi($), page, hasNext: hasNext($) };
}

export async function getTop10(): Promise<Card[]> {
  const $ = await load("/", 1800);
  if (!$) return [];
  return $(".topten-animesu li")
    .map((_, el) => {
      const a = $(el).find("a").first();
      const card: Card = {
        slug: slugOf(a.attr("href")),
        kind: "anime",
        title: clean($(el).find(".judul").text()) || clean(a.attr("title")),
        image: $(el).find("img").attr("src") || "",
        score: clean($(el).find(".rating").text()).replace("★", "").trim() || undefined,
      };
      return card;
    })
    .get()
    .filter((c) => c.slug);
}

export async function getAnimeList(opts: {
  page?: number;
  title?: string;
  genre?: string;
  order?: string;
  status?: string;
  type?: string;
}): Promise<Paged<Card>> {
  const page = opts.page || 1;
  const q = new URLSearchParams();
  if (opts.title) q.set("title", opts.title);
  if (opts.genre) q.append("genre[]", opts.genre);
  if (opts.status) q.set("status", opts.status);
  if (opts.type) q.set("type", opts.type);
  q.set("order", opts.order || "update");
  const $ = await load(`/daftar-anime-2/${page > 1 ? `page/${page}/` : ""}?${q}`, 900);
  if (!$) return empty(page);
  return { items: parseAnimepost($), page, hasNext: hasNext($) };
}

/** Anime-only search (one card per series/season, no episodes or batches). */
export async function search(query: string, page = 1): Promise<Paged<Card>> {
  const r = await getAnimeList({ title: query, page, order: "title" });
  return { ...r, items: r.items.filter((c) => c.kind === "anime") };
}

export async function getBatchList(page = 1): Promise<Paged<Card>> {
  const $ = await load(`/daftar-batch/${page > 1 ? `page/${page}/` : ""}`, 1800);
  if (!$) return empty(page);
  return { items: parseAnimepost($), page, hasNext: hasNext($) };
}

export async function getAnime(slug: string): Promise<AnimeDetail | null> {
  if (slug.startsWith(KN)) return knAnime(slug.slice(KN.length));
  if (slug.startsWith(YLP)) return ylAnime(slug.slice(YLP.length));
  if (slug.startsWith(OPP)) return opAnime(slug.slice(OPP.length));
  if (slug.startsWith(ALT)) return odAnime(slug.slice(ALT.length));
  return shAnime(slug);
}

/** Samehadaku series page (the unprefixed/default source). */
async function shAnime(slug: string): Promise<AnimeDetail | null> {
  const $ = await load(`/anime/${encodeURIComponent(cleanSlug(slug))}/`, 900);
  if (!$) return null;
  const main = $("main");

  const genres: { slug: string; name: string }[] = [];
  main.find('.entry-content-single').first().parent().find('a[href*="/genre/"]').each((_, a) => {
    const g = { slug: slugOf($(a).attr("href")), name: clean($(a).text()) };
    if (g.slug && !genres.some((x) => x.slug === g.slug)) genres.push(g);
  });

  const seen = new Set<string>();
  const episodes: Episode[] = [];
  main.find("h4 a").each((_, a) => {
    const href = $(a).attr("href") || "";
    const s = slugOf(href);
    if (!s || seen.has(s) || href.includes("/anime/") || href.includes("/batch/")) return;
    seen.add(s);
    const title = clean($(a).text());
    const row = $(a).closest("h4").parent();
    episodes.push({
      slug: s,
      title,
      number: title.match(/Episode\s*([\d.]+)/i)?.[1] || "",
      date: clean(row.find("span").last().text()),
    });
  });

  const info: { label: string; value: string }[] = [];
  main.find("span.w-28").each((_, s) => {
    const label = clean($(s).text());
    const value = clean($(s).next("span").text());
    if (label && value) info.push({ label, value });
  });

  // The source page caps the list at 100 — fetch the full list from the WP category instead.
  if (episodes.length >= 100) {
    const all = await allEpisodesOf(episodes[0].slug).catch(() => null);
    if (all && all.length > episodes.length) {
      const known = new Set(all.map((e) => e.slug));
      episodes.splice(0, episodes.length, ...all, ...episodes.filter((e) => !known.has(e.slug)));
      episodes.sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0));
    }
  }

  const batchHref = main.find('a[href*="/batch/"]').attr("href");
  return {
    slug,
    title: clean(main.find("h1").first().text()).replace(/\s*Sub Indo$/i, ""),
    image: main.find("img.object-cover").first().attr("src") || "",
    synopsis: clean(main.find(".entry-content-single").first().text()),
    score: clean(main.find(".font-extrabold").first().text()),
    genres,
    info,
    episodes,
    batch: batchHref ? slugOf(batchHref) : undefined,
  };
}

function parseDownloads($: $T): DownloadGroup[] {
  return $(".download-eps")
    .map((_, box) => ({
      format: clean($(box).find("p").first().text()) || "Download",
      qualities: $(box)
        .find("li")
        .map((_, li) => ({
          quality: clean($(li).find("strong").first().text()),
          links: $(li)
            .find("a")
            .map((_, a) => ({ host: clean($(a).text()), url: $(a).attr("href") || "" }))
            .get()
            .filter((l) => l.url.startsWith("http")),
        }))
        .get()
        .filter((q) => q.links.length),
    }))
    .get()
    .filter((g) => g.qualities.length);
}

export async function getEpisode(slug: string): Promise<EpisodeDetail | null> {
  if (slug.startsWith(KN)) return knEpisode(slug.slice(KN.length));
  if (slug.startsWith(YLP)) return ylEpisode(slug.slice(YLP.length));
  if (slug.startsWith(OPP)) return opEpisode(slug.slice(OPP.length));
  if (slug.startsWith(ALT)) return odEpisode(slug.slice(ALT.length));
  return shEpisode(slug);
}

/**
 * Supplement missing HD (720p/1080p) direct MP4 servers from YLnime when Samehadaku's
 * links have expired (common on movies like Suzume and older series).
 */
async function ylSupplementServers(title: string, slug: string): Promise<EpisodeDetail["servers"]> {
  const fromTitle = title.match(/^(.*?)\s+Episode\s+([\d.]+)/i);
  const q = fromTitle ? { title: fromTitle[1], number: fromTitle[2] } : parseEpisodeSlug(slug);
  if (!q?.title) return [];
  const series = await findOn("yl", q.title).catch(() => null);
  if (!series) return [];
  const a = await ylAnime(series.slug.slice(YLP.length)).catch(() => null);
  if (!a?.episodes.length) return [];
  const n = Number(q.number);
  const ep = a.episodes.find((e) => Number(e.number) === n) || (a.episodes.length === 1 ? a.episodes[0] : null);
  if (!ep) return [];
  const detail = await ylEpisode(ep.slug.slice(YLP.length)).catch(() => null);
  return detail?.servers || [];
}

/** Samehadaku episode page (the unprefixed/default source). */
async function shEpisode(slug: string): Promise<EpisodeDetail | null> {
  const $ = await load(`/${encodeURIComponent(cleanSlug(slug))}/`, 1800);
  if (!$) return null;
  const title = clean($("h1").first().text()) || slug.replace(/-/g, " ");
  const embeds: EpisodeDetail["servers"] = [];
  $(".east_player_option").each((_, el) => {
    const embed = $(el).attr("data-embed") || "";
    const src = cheerio.load(embed)("iframe").attr("src") || $(el).attr("data-url") || "";
    const name = clean($(el).text()) || `Server ${embeds.length + 1}`;
    if (src.startsWith("http")) embeds.push({ name, url: src, resolution: resolutionOf(name), kind: "iframe" });
  });
  if (!embeds.length) {
    const src = $("#pembed iframe").attr("src");
    if (src) embeds.push({ name: "Default", url: src, resolution: "Auto", kind: "iframe" });
  }
  const downloads = parseDownloads($);
  const [pd, fd, liveEmbeds] = await Promise.all([
    pixeldrainServers(downloads).catch(() => []),
    filedonServers(downloads).catch(() => []),
    // Drop sametv.online (403 cross-origin) and deleted Mega files ([-6]) up front
    Promise.all(
      embeds
        .filter((s) => !/sametv\.online/i.test(s.url))
        .map(async (s) => {
          const megaId = s.url.match(/mega\.(?:nz|co\.nz)\/embed\/([A-Za-z0-9_-]+)/i)?.[1];
          if (megaId && !(await megaAlive(megaId).catch(() => true))) return null;
          return s;
        }),
    ).then((list) => list.filter((s): s is EpisodeDetail["servers"][number] => !!s)),
  ]);

  // If Samehadaku lacks live 720p or 1080p MP4s (e.g. older series/movies with expired links),
  // automatically supplement with YLnime's live direct MP4 streams.
  const has720 = pd.some((s) => s.resolution === "720p");
  const has1080 = pd.some((s) => s.resolution === "1080p");
  const ylExtra = has720 && has1080 ? [] : await ylSupplementServers(title, slug).catch(() => []);

  const rawServers = [
    ...pd,
    ...ylExtra,
    ...fd,
    ...(liveEmbeds.length || pd.length || fd.length || ylExtra.length ? liveEmbeds : embeds),
  ];
  // deduplicate by URL while keeping the entry with a known resolution (e.g. Filedon 1080p over VIP STREAMING Auto)
  const seen = new Set<string>();
  const servers = rawServers.filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
  const navHref = (sel: string) => {
    const a = $(sel).find("a").not(".nonex").first();
    const h = a.attr("href");
    return h && h !== "#" ? slugOf(h) : undefined;
  };
  return {
    slug,
    title,
    animeSlug: navHref(".nvs.nvsc"),
    prev: navHref(".nvs:not(.nvsc):not(.rght)"),
    next: navHref(".nvs.rght"),
    servers,
    downloads,
  };
}

export async function getBatch(slug: string): Promise<BatchDetail | null> {
  const $ = await load(`/batch/${encodeURIComponent(cleanSlug(slug))}/`, 3600);
  if (!$) return null;
  return {
    slug,
    title: clean($("h1").first().text()),
    image: $('main img[src*="wp-content/uploads"]').first().attr("src") || "",
    downloads: parseDownloads($),
  };
}

export const GENRES: { slug: string; name: string }[] = [
  "Action", "Adventure", "Comedy", "Demons", "Drama", "Ecchi", "Fantasy", "Game", "Harem",
  "Historical", "Horror", "Isekai", "Josei", "Magic", "Martial Arts", "Mecha", "Military",
  "Music", "Mystery", "Psychological", "Parody", "Police", "Romance", "Samurai", "School",
  "Sci-Fi", "Seinen", "Shoujo", "Shounen", "Slice of Life", "Space", "Sports", "Super Power",
  "Supernatural", "Thriller", "Vampire",
].map((n) => ({ name: n, slug: n.toLowerCase().replace(/ /g, "-") }));

/* =====================================================================================
 * Primary source: Kuronime (Inertia/Svelte site). Slugs are namespaced with "kn--".
 * Pages are read from the embedded Inertia JSON; the player state comes from an
 * ECDH-encrypted API (see knSession). 720p and 1080p are resolved on every host so the
 * player can fall back between servers at the same resolution. The API is rate limited
 * (~120 calls per window), so lookups are cached and only HD qualities are fetched.
 * ===================================================================================== */
export const KN = "kn--";
const KNB = (process.env.KURONIME_BASE || "https://kuronime.sbs").replace(/\/$/, "");
/** `<html data-key-namespace>` — part of Kuronime's response-key derivation. */
const KN_NS = "kuro";

const knClean = (s?: string) =>
  clean(s).replace(/\s*Subtitle Indonesia\s*$/i, "").replace(/\s*Sub Indo\s*$/i, "");

type KnProps = Record<string, unknown>;

/** Read the Inertia payload (`<script data-page="app" type="application/json">`). */
function knPageProps(html: string): KnProps | null {
  const m = html.match(/<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try {
    const page = JSON.parse(m[1]) as { props?: KnProps };
    return page && typeof page === "object" && page.props ? page.props : null;
  } catch {
    return null;
  }
}

const knHtml = (path: string, revalidate = 900) =>
  unstable_cache(
    async () => {
      const url = path.startsWith("http") ? path : KNB + path;
      const r = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "text/html", "Accept-Language": "id,en;q=0.8" },
        signal: AbortSignal.timeout(15000),
      });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`Gagal mengambil ${url}: ${r.status}`);
      return r.text();
    },
    ["kn-html", path],
    { revalidate },
  )();

type KnAnime = {
  slug?: string;
  title?: string;
  poster?: string;
  banner?: string;
  description?: string;
  status?: string;
  type?: string;
  year?: number;
  premiered?: string;
  duration?: string;
  rating?: string;
  score?: number;
  genres?: { label?: string; href?: string }[];
  studios?: { label?: string }[];
};
type KnEpisode = {
  slug?: string;
  number?: number | string;
  title?: string;
  cover?: string;
  publishedDate?: string;
};

/** Cards from one Kuronime archive/search page (`/anime?q=…`). */
function knCards(props: KnProps | null): Card[] {
  const list = Array.isArray(props?.anime) ? (props.anime as KnAnime[]) : [];
  return list
    .map((a): Card => ({
      slug: KN + (a.slug || ""),
      kind: "anime",
      title: clean(a.title),
      image: a.poster || "",
      type: a.type || undefined,
      status: a.status || undefined,
      score: a.score != null ? String(a.score) : undefined,
    }))
    .filter((c) => !!c.slug && c.slug !== KN && !!c.title);
}

/** Search Kuronime (the archive page filters with `q`). */
export async function knSearch(query: string, page = 1): Promise<Card[]> {
  const q = new URLSearchParams({ q: query });
  if (page > 1) q.set("page", String(page));
  const html = await knHtml(`/anime?${q}`, 1800).catch(() => null);
  return html ? knCards(knPageProps(html)) : [];
}

const knAnime = (slug: string) =>
  unstable_cache(
    async (): Promise<AnimeDetail | null> => {
      const html = await knHtml(`/anime/${encodeURIComponent(cleanSlug(slug))}?ref=single_page`, 900).catch(() => null);
      const props = html ? knPageProps(html) : null;
      const a = props?.anime as KnAnime | undefined;
      const list = Array.isArray(props?.episodes) ? (props.episodes as KnEpisode[]) : [];
      if (!a?.slug || !list.length) return null;

      // the archive returns episodes oldest → newest; the app expects newest first
      const episodes: Episode[] = [...list].reverse().map((e) => ({
        slug: KN + (e.slug || ""),
        title: knClean(e.title) || `Episode ${e.number ?? ""}`,
        number: String(e.number ?? ""),
        date: clean(e.publishedDate),
        image: e.cover || undefined,
      })).filter((e) => e.slug !== KN);

      const genres = (Array.isArray(a.genres) ? a.genres : [])
        .map((g) => ({
          slug: slugOf(g.href || "") || clean(g.label).toLowerCase().replace(/\s+/g, "-"),
          name: clean(g.label),
        }))
        .filter((g) => !!g.name);

      const info: { label: string; value: string }[] = [];
      const add = (label: string, value?: string | number | null) => {
        const v = value == null ? "" : clean(String(value));
        if (v) info.push({ label, value: v });
      };
      add("Tipe", a.type);
      add("Status", a.status);
      add("Tahun", a.year);
      add("Musim", a.premiered);
      add("Durasi", a.duration);
      add("Rating", a.rating);
      add("Studio", (Array.isArray(a.studios) ? a.studios : []).map((s) => s.label).filter(Boolean).join(", "));

      return {
        slug: KN + slug,
        title: knClean(a.title) || slug,
        image: a.poster || a.banner || "",
        synopsis: clean(a.description),
        score: a.score != null ? String(a.score) : "",
        genres,
        info,
        episodes,
      };
    },
    ["kn-anime", slug],
    { revalidate: 900 },
  )();

const knB64 = (buf: Buffer) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const knUnb64 = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

type KnEnvelope = { v: number; k: string; n: string; c: string };

/** Decrypt a version-1 response: ECDH → HKDF-SHA256 → AES-256-GCM. */
function knDecrypt(env: KnEnvelope, priv: Buffer, pubRaw: Buffer, endpoint: string): unknown {
  const shared = crypto.createECDH("prime256v1");
  shared.setPrivateKey(priv);
  const secret = shared.computeSecret(knUnb64(env.k));
  const key = Buffer.from(crypto.hkdfSync("sha256", secret, pubRaw, `${KN_NS}-response-v1:${endpoint}`, 32));
  const data = knUnb64(env.c);
  const iv = knUnb64(env.n);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(`v1:${endpoint}`));
  decipher.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

type KnPost = (endpoint: string, slug: string, extra?: Record<string, unknown>) => Promise<unknown>;

/** `/api/v1/episodes/...` allows ~120 requests per window; stop asking once we are blocked. */
let knBlockedUntil = 0;
let knCachedSession: { at: number; post: KnPost } | null = null;

/** One Kuronime API session (CSRF cookies + ECDH keypair) reused for the stream request and mirrors. */
async function knNewSession(): Promise<KnPost> {
  const t = await fetch(`${KNB}/api/v1/csrf-token`, {
    headers: { Accept: "application/json", "User-Agent": UA },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const cookies = ((t.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() || [])
    .map((c) => c.split(";")[0])
    .filter(Boolean);
  const xsrfRaw = cookies.find((c) => c.startsWith("__Host-kucinghitam-xsrf="))?.split("=").slice(1).join("=") || "";
  let xsrf = xsrfRaw;
  try { xsrf = decodeURIComponent(xsrfRaw); } catch { /* already decoded */ }
  const cookie = cookies.join("; ");

  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const pubRaw = ecdh.getPublicKey();
  const priv = ecdh.getPrivateKey();

  return async (endpoint: string, slug: string, extra: Record<string, unknown> = {}): Promise<unknown> => {
    if (Date.now() < knBlockedUntil) throw new Error("kuronime rate limited");
    const r = await fetch(`${KNB}/api/v1/episodes/${encodeURIComponent(slug)}/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
        "X-XSRF-TOKEN": xsrf,
        Cookie: cookie,
        Referer: `${KNB}/${slug}`,
        Origin: KNB,
        "User-Agent": UA,
      },
      body: JSON.stringify({ ...extra, k: knB64(pubRaw) }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (r.status === 429) {
      // the hourly quota is gone; remember it so the rest of the page gives up at once
      const wait = Number(r.headers.get("retry-after") || 0);
      knBlockedUntil = Date.now() + (Number.isFinite(wait) && wait > 0 ? Math.min(wait, 3600) : 300) * 1000;
      throw new Error("kuronime rate limited");
    }
    const text = await r.text();
    let json: unknown;
    try { json = JSON.parse(text); } catch { return null; }
    const env = json as Partial<KnEnvelope> | null;
    if (env && env.v === 1 && typeof env.k === "string" && typeof env.n === "string" && typeof env.c === "string") {
      try { return knDecrypt(env as KnEnvelope, priv, pubRaw, endpoint); } catch { return null; }
    }
    return json;
  };
}

/** Reuse the CSRF cookie + keypair for a few minutes instead of opening a session per request. */
function knSession(): Promise<KnPost> {
  if (knCachedSession && Date.now() - knCachedSession.at < 5 * 60_000) return Promise.resolve(knCachedSession.post);
  return knNewSession().then((post) => {
    knCachedSession = { at: Date.now(), post };
    return post;
  });
}

type KnStream = {
  url?: string | null;
  mirrors?: { host?: string; name?: string; sources?: { label?: string }[] }[];
  downloads?: { label?: string; links?: { host?: string; name?: string }[] }[];
};

const knPixeldrain = (u: string) => u.match(/pixeldrain\.(?:com|net)\/u\/([A-Za-z0-9]+)/i)?.[1];

/** Turn a resolved mirror URL into something the player can show (Pixeldrain → direct MP4). */
function knPlayable(url: string): { url: string; kind: "iframe" | "mp4" } {
  const pd = knPixeldrain(url);
  if (pd) return { url: `https://pixeldrain.com/api/file/${pd}`, kind: "mp4" };
  if (/nova\.storage\/d\//i.test(url)) return { url: url.replace("/d/", "/e/"), kind: "iframe" };
  return { url, kind: "iframe" };
}

/** The download page of the file behind a resolved player URL (same host, same id). */
function knDownloadUrl(url: string): string {
  const pd = knPixeldrain(url);
  if (pd) return `https://pixeldrain.com/u/${pd}`;
  const mp4 = url.match(/mp4upload\.com\/embed-([A-Za-z0-9]+)\.html/i);
  if (mp4) return `https://www.mp4upload.com/${mp4[1]}`;
  return url;
}

const knSleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Run tasks with a small concurrency cap (Kuronime answers 429 to big bursts). */
async function knPool<T>(tasks: (() => Promise<T>)[], limit = 4): Promise<T[]> {
  const out: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}

/** Resolve a mirror URL, retrying once when the answer is empty (gives up while rate limited). */
async function knMirrorUrl(
  post: KnPost,
  slug: string,
  extra: Record<string, unknown>,
): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await post("mirror", slug, extra).catch(() => null);
    const url = typeof (res as { url?: unknown })?.url === "string" ? (res as { url: string }).url : "";
    if (/^https?:\/\//i.test(url)) return url;
    if (Date.now() < knBlockedUntil) return "";
    if (attempt === 0) await knSleep(200);
  }
  return "";
}

/** Only these qualities are scraped: each one costs one API call per host. */
const KN_QUALITIES = /^(1080|720)p$/i;

const knEpisode = (slug: string) =>
  unstable_cache(
    async (): Promise<EpisodeDetail | null> => {
      // a network/Cloudflare failure throws (nothing gets cached), a 404 means "not here"
      const html = await knHtml(`/${encodeURIComponent(cleanSlug(slug))}?ref=single_page`, 1800);
      const props = html ? knPageProps(html) : null;
      const ep = props?.episode as KnEpisode | undefined;
      const anime = props?.anime as KnAnime | undefined;
      if (!ep) return null;
      const post = await knSession();

      // `/stream` is the only call that may abort the whole lookup: when it is rate limited we
      // throw so nothing is cached and the page can fall back to another source.
      const data = (await post("stream", slug)) as KnStream | null;
      const mirrors = (Array.isArray(data?.mirrors) ? data.mirrors : []).map((m) => ({
        host: clean(m.host),
        name: clean(m.name),
        sources: (Array.isArray(m.sources) ? m.sources : []).map((s) => clean(s.label)).filter(Boolean),
      })).filter((m) => !!m.host);

      // one server per (host, quality) so the player can fall back across hosts per resolution;
      // 720p comes first because the player opens on the first server's resolution
      const wanted = (labels: string[]) => {
        const hd = labels.filter((l) => KN_QUALITIES.test(l));
        return hd.length ? ["720p", "1080p"].flatMap((q) => hd.filter((l) => l.toLowerCase() === q)) : labels;
      };
      const serverTasks: (() => Promise<EpisodeDetail["servers"][number] | null>)[] = [];
      const resolved = new Map<string, string>();
      for (const m of mirrors) {
        for (const quality of wanted(m.sources)) {
          serverTasks.push(async () => {
            const url = await knMirrorUrl(post, slug, { kind: "embed", host: m.host, label: quality });
            if (!url) return null;
            resolved.set(`${m.host}|${quality}`, url);
            const playable = knPlayable(url);
            return { name: `${m.name || m.host} ${quality}`, url: playable.url, resolution: quality, kind: playable.kind };
          });
        }
      }
      const allServers = (await knPool(serverTasks)).filter((s): s is EpisodeDetail["servers"][number] => !!s);
      // nova.storage forbids third-party iframe embedding (X-Frame-Options / frame-ancestors)
      const servers = allServers.filter((s) => !/nova\.storage/i.test(s.url));
      if (!servers.length) throw new Error("kuronime: no playable mirror");

      // the download list of an episode points at the same hosts/qualities: reuse the URLs we
      // already resolved instead of spending one more API call per link
      const hostName = new Map(mirrors.map((m) => [m.host, m.name || m.host]));
      const byQuality = new Map<string, { host: string; url: string }[]>();
      for (const [key, url] of resolved) {
        const [host, quality] = key.split("|");
        const list = byQuality.get(quality) || [];
        list.push({ host: hostName.get(host) || host, url: knDownloadUrl(url) });
        byQuality.set(quality, list);
      }
      const downloads: DownloadGroup[] = byQuality.size
        ? [{
            format: "MP4",
            qualities: [...byQuality.entries()]
              .sort(([a], [b]) => parseInt(b) - parseInt(a))
              .map(([quality, links]) => ({ quality, links })),
          }]
        : [];

      const nav = (href?: string | null) => {
        const s = href ? slugOf(href) : "";
        return s ? KN + s : undefined;
      };
      return {
        slug: KN + slug,
        title: knClean(ep.title) || knClean(String(props?.heading || "")) || slug,
        animeSlug: anime?.slug ? KN + anime.slug : undefined,
        prev: nav(props?.prevHref as string | undefined),
        next: nav(props?.nextHref as string | undefined),
        servers,
        downloads,
      };
    },
    ["kn-episode-v2", slug],
    { revalidate: 86400 },
  )();

/* =====================================================================================
 * Fallback source: OtakuDesu (Indonesian subs). Used when Samehadaku doesn't have a title,
 * an episode is missing, or its players fail. Only public pages are read (GET).
 * Slugs from this source are namespaced with "od--" so routes, likes, history etc. work
 * unchanged: /anime/od--1piece-sub-indo, /watch/od--wpoiec-episode-1180-sub-indo.
 * ===================================================================================== */
export const ALT = "od--";
/** Any non-Samehadaku slug (Kuronime "kn--", OtakuDesu "od--", Oploverz "op--", YLnime "yl--"). */
export const isAlt = (slug: string) => /^(kn|od|op|yl)--/.test(slug);
const OD = (process.env.OTAKUDESU_BASE || "https://otakudesu.host").replace(/\/$/, "");
const odSlug = (href = "") => slugOf(href);
const odTitle = (s: string) => clean(s).replace(/\s*\(Episode[^)]*\)/i, "").replace(/\s*Subtitle Indonesia\s*$/i, "").replace(/\s*Sub Indo\s*$/i, "");

/** Search OtakuDesu (anime only). */
export async function odSearch(query: string): Promise<Card[]> {
  const $ = await load(`${OD}/?s=${encodeURIComponent(query)}&post_type=anime`, 1800).catch(() => null);
  if (!$) return [];
  return $("ul.chivsrc li").map((_, li) => {
    const a = $(li).find("h2 a").first();
    const sets = $(li).find(".set").map((_, s) => clean($(s).text())).get();
    const field = (k: string) => sets.find((s) => s.startsWith(k))?.split(":").slice(1).join(":").trim();
    const card: Card = {
      slug: ALT + odSlug(a.attr("href")),
      kind: "anime",
      title: odTitle(a.text()),
      image: $(li).find("img").attr("src") || "",
      status: field("Status"),
      score: field("Rating") || undefined,
    };
    return card;
  }).get().filter((c) => c.slug !== ALT);
}

async function odAnime(slug: string): Promise<AnimeDetail | null> {
  const $ = await load(`${OD}/anime/${encodeURIComponent(cleanSlug(slug))}/`, 900).catch(() => null);
  if (!$ || !$(".infozingle").length) return null;
  const info: { label: string; value: string }[] = [];
  const genres: { slug: string; name: string }[] = [];
  $(".infozingle p").each((_, p) => {
    const t = clean($(p).text());
    const i = t.indexOf(":");
    if (i < 1) return;
    const label = t.slice(0, i).trim();
    const value = t.slice(i + 1).trim();
    if (/^genre/i.test(label)) {
      $(p).find("a").each((_, a) => { genres.push({ slug: odSlug($(a).attr("href")), name: clean($(a).text()) }); });
    } else if (value && !/^judul$/i.test(label)) info.push({ label, value });
  });
  // the block titled "... Episode List ..." holds the per-episode links
  const list = $(".episodelist").filter((_, e) => /episode list/i.test($(e).find(".monktit").text())).first();
  const episodes: Episode[] = list.find("li").map((_, li) => {
    const a = $(li).find("a").first();
    const title = odTitle(a.text());
    return {
      slug: ALT + odSlug(a.attr("href")),
      title,
      number: title.match(/Episode\s*([\d.]+)/i)?.[1] || "",
      date: clean($(li).find(".zeebr").text()).replace(",", " "),
    };
  }).get().filter((e) => e.slug !== ALT);
  const judul = clean($(".infozingle p").filter((_, p) => /^\s*Judul/i.test($(p).text())).first().text()).replace(/^Judul\s*:\s*/i, "");
  return {
    slug: ALT + slug,
    title: judul || odTitle($(".jdlrx h1").text()),
    image: $(".fotoanime img").attr("src") || "",
    synopsis: clean($(".sinopc").text()),
    score: info.find((x) => /skor/i.test(x.label))?.value || "",
    genres,
    info: info.filter((x) => !/skor/i.test(x.label)),
    episodes,
    batch: undefined,
  };
}

async function odEpisode(slug: string): Promise<EpisodeDetail | null> {
  const $ = await load(`${OD}/episode/${encodeURIComponent(cleanSlug(slug))}/`, 1800).catch(() => null);
  if (!$ || !$("h1.posttl").length) return null;
  const servers: EpisodeDetail["servers"] = [];
  const src = $("#pembed iframe, .responsive-embed-stream iframe").first().attr("src");
  if (src?.startsWith("http")) {
    // OtakuDesu's own player page just wraps a plain MP4 — play that file directly in our
    // native <video> (more reliable than the nested iframe); keep the iframe as backup.
    const mp4 = await odDirectVideo(src).catch(() => null);
    if (mp4) servers.push({ name: "OtakuDesu", url: mp4, resolution: mp4.match(/_(\d{3,4})p/i)?.[1] ? `${mp4.match(/_(\d{3,4})p/i)![1]}p` : "Auto", kind: "mp4" });
    servers.push({ name: "OtakuDesu (embed)", url: src, resolution: "Auto", kind: "iframe" });
  }

  // downloads: <li><strong>Mp4 360p</strong> <a>Filedon</a> …</li>
  const groups = new Map<string, DownloadGroup>();
  $(".download ul li").each((_, li) => {
    const head = clean($(li).find("strong").first().text());
    const m = head.match(/^(\S+)\s+(.+)$/);
    const format = (m?.[1] || "Download").toUpperCase();
    const quality = m?.[2] || head;
    const links = $(li).find("a").map((_, a) => ({ host: clean($(a).text()), url: $(a).attr("href") || "" })).get().filter((l) => l.url.startsWith("http"));
    if (!links.length) return;
    if (!groups.has(format)) groups.set(format, { format, qualities: [] });
    groups.get(format)!.qualities.push({ quality, links });
  });

  const nav = (re: RegExp) => {
    const a = $(".flir a").filter((_, x) => re.test($(x).text())).first();
    const h = a.attr("href");
    return h ? ALT + odSlug(h) : undefined;
  };
  return {
    slug: ALT + slug,
    title: odTitle($("h1.posttl").text()),
    animeSlug: nav(/all episodes|semua/i),
    prev: nav(/prev/i),
    next: nav(/next/i),
    // direct videos first (most reliable on OtakuDesu), embed iframe last
    servers: [
      ...servers.filter((s) => s.kind === "mp4"),
      ...(await pixeldrainServers([...groups.values()]).catch(() => [])),
      ...(await megaServers([...groups.values()]).catch(() => [])),
      ...servers.filter((s) => s.kind !== "mp4"),
    ],
    downloads: [...groups.values()],
  };
}

export type OngoingItem = { slug: string; title: string; image: string; episode?: string; day: string; date?: string };

/**
 * OtakuDesu's "ongoing" list: every airing series with its weekly release day, latest
 * episode and cover — used for the schedule, so it only lists anime that are on the site.
 */
export async function odOngoing(): Promise<OngoingItem[]> {
  const out: OngoingItem[] = [];
  for (let page = 1; page <= 6; page++) {
    const $ = await load(`${OD}/ongoing-anime/${page > 1 ? `page/${page}/` : ""}`, 3 * 3600).catch(() => null);
    if (!$) break;
    const items = $(".venz ul li");
    if (!items.length) break;
    items.each((_, li) => {
      const a = $(li).find(".thumb a, a").first();
      const slug = odSlug(a.attr("href"));
      if (!slug) return;
      out.push({
        slug: ALT + slug,
        title: odTitle($(li).find(".jdlflm").first().text() || a.attr("title") || ""),
        image: $(li).find("img").first().attr("src") || "",
        episode: clean($(li).find(".epz").first().text()).replace(/^Episode\s*/i, "") || undefined,
        day: clean($(li).find(".epztipe").first().text()),
        date: clean($(li).find(".newnime").first().text()) || undefined,
      });
    });
    if (!$(".pagination .next, a.next.page-numbers").length) break;
  }
  // OtakuDesu keeps finished series in "ongoing" for a long time: drop anything whose
  // latest episode is older than two weeks (a weekly show would have a newer one).
  return out.filter((x, i) => x.title && out.findIndex((y) => y.slug === x.slug) === i && isRecent(x.date));
}

const MONTHS = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"];
const MONTHS_EN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "12 Nov" → true when that date (this year, or last year if it would be in the future) is ≤ 14 days ago. */
function isRecent(date?: string, days = 14) {
  const m = date?.toLowerCase().match(/(\d{1,2})\s*([a-z]{3})/);
  if (!m) return true; // unknown format: keep
  let mon = MONTHS.indexOf(m[2]);
  if (mon < 0) mon = MONTHS_EN.indexOf(m[2]);
  if (mon < 0) return true;
  const now = new Date();
  let d = new Date(now.getFullYear(), mon, Number(m[1]));
  if (d.getTime() - now.getTime() > 2 * 86400e3) d = new Date(now.getFullYear() - 1, mon, Number(m[1]));
  return now.getTime() - d.getTime() <= days * 86400e3;
}

/**
 * Whether a fallback series actually plays: one of its newest episodes has a server
 * that isn't dead. Cached; used to hide broken results (no player / dead embeds).
 */
export const isPlayableSeries = (slug: string) =>
  unstable_cache(
    async () => {
      const a = await getAnime(slug).catch(() => null);
      if (!a || !a.episodes.length) return false;
      for (const e of a.episodes.slice(0, 2)) {
        const ep = await getEpisode(e.slug).catch(() => null);
        if (!ep?.servers.length) continue;
        // strict check (fails closed): the embed must answer with a real player page
        const ok = await Promise.all(
          ep.servers.slice(0, 8).map(async (s) => {
            if (s.kind === "mp4") return true;
            const r = await httpGet(s.url, 3, 12000).catch(() => null);
            return !!r && r.status < 400 && /<(html|body|div|video|iframe)\b/i.test(r.body) && !DEAD_RE.test(r.body.slice(0, 20000));
          }),
        );
        if (ok.some(Boolean)) return true;
      }
      return false;
    },
    ["playable-series-v3", slug],
    { revalidate: 6 * 3600 },
  )();

/** Read the plain video URL from an OtakuDesu "desustream" player page (public page, GET). */
async function odDirectVideo(embedUrl: string, depth = 0): Promise<string | null> {
  if (!/desustream\.|desudrive|odcloud/i.test(embedUrl)) return null;
  const $ = await load(embedUrl, 3600).catch(() => null);
  if (!$) return null;
  const html = $.html();
  // any plain video file referenced by the player page (videoURL = "…", <source src>, file: "…")
  const direct =
    html.match(/videoURL\s*=\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i)?.[1] ||
    $("video source[src], video[src]").map((_, el) => $(el).attr("src")).get().find((s) => /^https?:\/\/.+\.mp4/i.test(s || "")) ||
    html.match(/["'](https?:\/\/[^"'\s]+\.mp4(?:\?[^"'\s]*)?)["']/i)?.[1];
  if (direct) return direct.replace(/\\\//g, "/");
  // one level of nested player pages (the "new" desustream players wrap another page)
  if (depth < 1) {
    const inner = $("iframe[src]").map((_, el) => $(el).attr("src")).get().find((s) => /^https?:\/\//i.test(s || ""));
    if (inner) return odDirectVideo(new URL(inner, embedUrl).toString(), depth + 1);
  }
  return null;
}

/* ---------- matching a Samehadaku title/episode to the fallback source ---------- */
const norm = (s: string) =>
  s.toLowerCase()
    .replace(/\bs(\d+)\b/g, " $1 ") // "s2" → "2"
    .replace(/\b(\d+)(st|nd|rd|th)\s+season\b/g, " $1 ") // "2nd season" → "2"
    .replace(/\b(sub(title)?\s*indo(nesia)?|season|part|the|movie)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function similarity(a: string, b: string) {
  // "ao ashi 2" vs "aoashi 2": same once spaces are ignored
  if (norm(a).replace(/ /g, "") === norm(b).replace(/ /g, "")) return 1;
  const A = new Set(norm(a).split(" ").filter(Boolean));
  const B = new Set(norm(b).split(" ").filter(Boolean));
  if (!A.size || !B.size) return 0;
  let hit = 0;
  A.forEach((w) => { if (B.has(w)) hit++; });
  return hit / Math.max(A.size, B.size);
}

/* ---------- source chain: Kuronime → Samehadaku → YLnime → OtakuDesu → Oploverz ---------- */
export type SourceId = "kn" | "sh" | "yl" | "od" | "op";
const CHAIN: SourceId[] = ["kn", "sh", "yl", "od", "op"];
export const sourceOf = (slug: string): SourceId =>
  slug.startsWith(KN) ? "kn"
    : slug.startsWith(YLP) ? "yl"
      : slug.startsWith(ALT) ? "od"
        : slug.startsWith(OPP) ? "op"
          : "sh";
const altSearchFn: Record<SourceId, (q: string) => Promise<Card[]>> = {
  kn: knSearch,
  sh: (q) => search(q).then((r) => r.items),
  yl: ylSearch,
  od: odSearch,
  op: opSearch,
};
const altAnimeFn: Record<SourceId, (slug: string) => Promise<AnimeDetail | null>> = {
  kn: (s) => knAnime(s.slice(KN.length)),
  sh: (s) => shAnime(s),
  yl: (s) => ylAnime(s.slice(YLP.length)),
  od: (s) => odAnime(s.slice(ALT.length)),
  op: (s) => opAnime(s.slice(OPP.length)),
};

/**
 * Sources to try after `after` failed. Kuronime is always preferred first unless it was
 * the source that just failed, so a Samehadaku miss still checks Kuronime before the rest.
 * Sources in `tried` (already visited during this redirect chain) are never retried, which
 * keeps a Kuronime ↔ Samehadaku failure from bouncing back and forth forever.
 */
function afterChain(after: SourceId, tried: SourceId[] = []): SourceId[] {
  const rest = CHAIN.slice(CHAIN.indexOf(after) + 1);
  const ordered: SourceId[] = after === "kn" ? rest : ["kn", ...rest.filter((s) => s !== "kn")];
  return ordered.filter((s) => s !== after && !tried.includes(s));
}

/** Parse the `?tried=kn,sh` redirect-chain marker (unknown values are dropped). */
export function parseTriedParam(raw?: string): SourceId[] {
  if (!raw) return [];
  const valid = new Set<string>(CHAIN);
  return [...new Set(raw.split(",").map((s) => s.trim()).filter((s) => valid.has(s)))] as SourceId[];
}

/** Best series for a title on one source (≥ 60% word overlap), or null. */
async function findOn(src: SourceId, title: string): Promise<Card | null> {
  const words = norm(title).split(" ").filter((w) => !/^\d+$/.test(w)).slice(0, 5);
  if (!words.length) return null;
  // try the spaced and the joined form ("ao ashi" / "aoashi"), keep unique results
  const queries = [...new Set([words.join(" "), words.join("")])];
  const all = (await Promise.all(queries.map((q) => altSearchFn[src](q).catch(() => [])))).flat();
  const results = all.filter((c, i) => all.findIndex((x) => x.slug === c.slug) === i);
  let best: Card | null = null;
  let score = 0;
  for (const c of results) {
    const s = similarity(title, c.title);
    if (s > score) { score = s; best = c; }
  }
  return score >= 0.6 ? best : null;
}

/** Best series on the sources after `after` in the chain (Kuronime first, then Samehadaku…). */
export async function findAltAnime(title: string, after: SourceId = "sh", tried: SourceId[] = []): Promise<Card | null> {
  for (const src of afterChain(after, tried)) {
    const hit = await findOn(src, title).catch(() => null);
    if (hit) return hit;
  }
  return null;
}

/** Search every fallback source and merge (deduplicated by title). Samehadaku is separate. */
export async function altSearch(q: string): Promise<Card[]> {
  const [yl, od, op] = await Promise.all([ylSearch(q).catch(() => []), odSearch(q).catch(() => []), opSearch(q).catch(() => [])]);
  const merged = dedupeCards([...yl, ...od, ...op].filter((c) => !!c.image)).slice(0, 12);
  // hide series that can't be played at all (no working server on the newest episodes)
  const ok = await Promise.all(merged.map((c) => isPlayableSeries(c.slug).catch(() => true)));
  return merged.filter((_, i) => ok[i]);
}

/**
 * Best series on the site for a free-text title (e.g. from the airing schedule):
 * Kuronime first, then Samehadaku, then the remaining fallbacks. Returns a slug or null.
 */
export async function findOnSite(titles: string[]): Promise<string | null> {
  for (const title of titles.filter(Boolean)) {
    for (const src of CHAIN) {
      const hit = await findOn(src, title).catch(() => null);
      if (hit) return hit.slug;
    }
  }
  return null;
}

/**
 * The same episode on the next source(s) in the chain after `after`, or null.
 * e.g. Samehadaku episode → Kuronime → YLnime → OtakuDesu → Oploverz.
 */
export async function findAltEpisode(animeTitle: string, epNumber: string, after: SourceId = "sh", tried: SourceId[] = []): Promise<string | null> {
  const n = Number(epNumber);
  for (const src of afterChain(after, tried)) {
    const series = await findOn(src, animeTitle).catch(() => null);
    if (!series) continue;
    const a = await altAnimeFn[src](series.slug).catch(() => null);
    const ep = a?.episodes.find((e) => Number(e.number) === n) || (n === 1 && a?.episodes.length === 1 ? a.episodes[0] : undefined);
    if (ep) return ep.slug;
  }
  return null;
}

/* =====================================================================================
 * Third source: Oploverz (Indonesian subs, WordPress "AnimeStream" theme). Public pages
 * only. Slugs are namespaced with "op--".
 * ===================================================================================== */
export const OPP = "op--";
const OPB = (process.env.OPLOVERZ_BASE || "https://oploverz.ch").replace(/\/$/, "");
const opTitle = (s: string) => clean(s).replace(/\s*Subtitle Indonesia\s*$/i, "").replace(/\s*Sub Indo\s*$/i, "");

export async function opSearch(query: string): Promise<Card[]> {
  const $ = await load(`${OPB}/?s=${encodeURIComponent(query)}`, 1800).catch(() => null);
  if (!$) return [];
  return $(".listupd article .bsx a")
    .map((_, a) => {
      const href = $(a).attr("href") || "";
      if (!href.includes("/series/")) return null;
      const card: Card = {
        slug: OPP + slugOf(href),
        kind: "anime",
        title: opTitle($(a).attr("title") || $(a).find(".tt").text()),
        image: $(a).find("img").attr("src") || "",
        type: clean($(a).find(".typez").text()) || undefined,
        status: clean($(a).find(".epx").text()) || undefined,
      };
      return card;
    })
    .get()
    .filter((c): c is Card => !!c && c.slug !== OPP);
}

async function opAnime(slug: string): Promise<AnimeDetail | null> {
  const $ = await load(`${OPB}/series/${encodeURIComponent(cleanSlug(slug))}/`, 900).catch(() => null);
  if (!$ || !$(".eplister").length) return null;
  const info = $(".info-content .spe span")
    .map((_, s) => {
      const t = clean($(s).text());
      const i = t.indexOf(":");
      return i > 0 ? { label: t.slice(0, i).trim(), value: t.slice(i + 1).trim() } : null;
    })
    .get()
    .filter((x): x is { label: string; value: string } => !!x && !/posted by|updated on/i.test(x.label));
  const episodes: Episode[] = $(".eplister ul li")
    .map((_, li) => {
      const a = $(li).find("a").first();
      return {
        slug: OPP + slugOf(a.attr("href")),
        title: opTitle($(li).find(".epl-title").text()),
        number: clean($(li).find(".epl-num").text()).match(/[\d.]+/)?.[0] || "",
        date: clean($(li).find(".epl-date").text()),
      };
    })
    .get()
    .filter((e) => e.slug !== OPP);
  return {
    slug: OPP + slug,
    title: opTitle($("h1.entry-title").first().text()),
    image: $(".bigcontent .thumb img, .thumb img").first().attr("src") || "",
    synopsis: clean($(".entry-content[itemprop=description], .synp .entry-content").first().text()),
    score: clean($(".rating strong, .numscore").first().text()).replace(/^Rating\s*/i, ""),
    genres: $(".genxed a").map((_, a) => ({ slug: slugOf($(a).attr("href")), name: clean($(a).text()) })).get(),
    info,
    episodes,
    batch: undefined,
  };
}

async function opEpisode(slug: string): Promise<EpisodeDetail | null> {
  const $ = await load(`${OPB}/${encodeURIComponent(cleanSlug(slug))}/`, 1800).catch(() => null);
  if (!$ || !$(".player-embed, .dsu-server").length) return null;
  const servers: EpisodeDetail["servers"] = [];
  const seen = new Set<string>();
  const add = (name: string, html: string) => {
    let decoded = "";
    try { decoded = Buffer.from(html, "base64").toString("utf8"); } catch { /* not base64 */ }
    const src = cheerio.load(decoded || html)("iframe").attr("src") || "";
    if (!src.startsWith("http") || seen.has(src)) return;
    seen.add(src);
    servers.push({ name, url: src, resolution: resolutionOf(name), kind: "iframe" });
  };
  $(".dsu-server[data-embed]").each((_, el) => add(clean($(el).attr("data-label") || $(el).text()) || "Oploverz", $(el).attr("data-embed") || ""));
  $("select.mirror option[value]").each((_, o) => add(clean($(o).text()) || "Oploverz", $(o).attr("value") || ""));
  const def = $(".player-embed iframe").first().attr("src");
  if (def && def.startsWith("http") && !seen.has(def)) servers.unshift({ name: "Oploverz", url: def, resolution: "Auto", kind: "iframe" });

  const navTo = (re: RegExp) => {
    const a = $(".naveps a, .nvs a").filter((_, x) => re.test($(x).text())).first();
    const h = a.attr("href");
    return h && h !== "#" && !a.hasClass("nonex") ? slugOf(h) : undefined;
  };
  const series = navTo(/all episodes|semua/i);
  const prev = navTo(/prev/i);
  const next = navTo(/next/i);
  return {
    slug: OPP + slug,
    title: opTitle($("h1").first().text()),
    animeSlug: series ? OPP + series : undefined,
    prev: prev ? OPP + prev : undefined,
    next: next ? OPP + next : undefined,
    servers,
    downloads: [],
  };
}

/* =====================================================================================
 * Second source: YLnime (PHP site, query-string URLs). Its episode pages embed a plain
 * `const streams = [...]` list of direct MP4 files per resolution. Slugs:
 *   series  → "yl--<series>"                 ("/" in their ids is stored as "~")
 *   episode → "yl--<series>~e~<episode>"
 * ===================================================================================== */
export const YLP = "yl--";
const YLB = (process.env.YLNIME_BASE || "https://ylnime.com").replace(/\/$/, "");
const ylEnc = (s: string) => cleanSlug(s).replace(/\//g, "~");
const ylDec = (s: string) => s.replace(/~/g, "/");
const ylSep = "~e~";
/** Pull series / episode ids out of a "?series=…&episode=…" href. */
function ylParams(href?: string) {
  if (!href) return null;
  const q = new URLSearchParams((href.split("?")[1] || "").replace(/&amp;/g, "&"));
  const series = q.get("series");
  return series ? { series, episode: q.get("episode") || undefined } : null;
}
const ylUrl = (series: string, episode?: string, reso?: string) =>
  `${YLB}/?series=${encodeURIComponent(series)}` + (episode ? `&episode=${encodeURIComponent(episode)}` : "") + (reso ? `&reso=${reso}` : "");

export async function ylSearch(query: string): Promise<Card[]> {
  const $ = await load(`${YLB}/?search=${encodeURIComponent(query)}`, 1800).catch(() => null);
  if (!$) return [];
  return $(".card")
    .map((_, card) => {
      const p = ylParams($(card).find("a[href*='series=']").first().attr("href"));
      const title = clean($(card).find(".card-title").first().text());
      if (!p || p.episode || !title) return null;
      const c: Card = {
        slug: YLP + ylEnc(p.series),
        kind: "anime",
        title,
        image: $(card).find("img").first().attr("src") || "",
        score: clean($(card).find(".fa-star").parent().text()) || undefined,
        status: clean($(card).find(".bg-danger, .bg-success").first().text()) || undefined,
      };
      return c;
    })
    .get()
    .filter((c): c is Card => !!c && !c.image.includes("no-cover"));
}

async function ylAnime(id: string): Promise<AnimeDetail | null> {
  const series = ylDec(id);
  const $ = await load(ylUrl(series), 900).catch(() => null);
  if (!$) return null;
  const episodes: Episode[] = $("a.list-group-item[href*='episode=']")
    .map((_, a) => {
      const p = ylParams($(a).attr("href"));
      if (!p?.episode) return null;
      const label = clean($(a).find("span").first().text());
      return {
        slug: YLP + ylEnc(series) + ylSep + ylEnc(p.episode),
        title: label,
        number: label.match(/Episode\s*([\d.]+)/i)?.[1] || label.match(/[\d.]+/)?.[0] || "",
        date: clean($(a).find("small").first().text()),
      };
    })
    .get()
    .filter((e, i, all): e is Episode => !!e && all.findIndex((x) => x?.slug === e.slug) === i);
  const title = clean($("h1").first().text());
  if (!title || !episodes.length) return null;
  const head = $("h1").first().parent();
  const status = clean(head.find(".text-success, .text-warning").first().text());
  const type = clean(head.find(".border.rounded").first().text());
  return {
    slug: YLP + id,
    title,
    image: head.closest(".row").find("img").first().attr("src") || $("img.img-fluid").first().attr("src") || "",
    synopsis: clean(head.find("p").first().text()),
    score: "",
    genres: head.find("a[href*='search=']").map((_, a) => {
      const name = clean($(a).text()).replace(/,$/, "");
      return { slug: name.toLowerCase().replace(/\s+/g, "-"), name };
    }).get(),
    info: [
      status && { label: "Status", value: status },
      type && { label: "Tipe", value: type },
    ].filter((x): x is { label: string; value: string } => !!x),
    episodes,
  };
}

type YlStream = { reso: string; link: string };
function ylDecodeLink(link: string): string {
  if (!link.startsWith("~")) return link;
  try {
    return Buffer.from(link.slice(1), "base64").toString("utf8").split("").reverse().join("");
  } catch {
    return "";
  }
}
function ylStreams(html: string): YlStream[] {
  const raw = html.match(/const\s+streams\s*=\s*(?:ylBuka\s*\(\s*)?(\[[\s\S]*?\])\s*\)?\s*;/)?.[1];
  if (!raw) return [];
  try {
    return (JSON.parse(raw) as YlStream[])
      .map((s) => ({ ...s, link: typeof s?.link === "string" ? ylDecodeLink(s.link) : "" }))
      .filter((s) => /^https:\/\//.test(s.link));
  } catch {
    return [];
  }
}

async function ylEpisode(id: string): Promise<EpisodeDetail | null> {
  const i = id.indexOf(ylSep);
  if (i < 0) return null;
  const series = ylDec(id.slice(0, i));
  const episode = ylDec(id.slice(i + ylSep.length));
  // the default page has 720p; the others are separate pages (?reso=…)
  const pages = await Promise.all(
    [undefined, "360p", "480p", "1080p"].map((r) => load(ylUrl(series, episode, r), 1800).catch(() => null)),
  );
  const $ = pages[0];
  if (!$) return null;
  const seen = new Set<string>();
  const servers: EpisodeDetail["servers"] = [];
  for (const p of pages) {
    if (!p) continue;
    for (const s of ylStreams(p.html())) {
      if (/\.m3u8/i.test(s.link)) continue; // the player only does plain MP4 / iframes
      const url = s.link.replace(/\?download$/, ""); // Pixeldrain: stream instead of forcing a download
      if (seen.has(url)) continue;
      seen.add(url);
      const host = url.includes("pixeldrain") ? "Pixeldrain" : new URL(url).hostname.split(".").slice(-2, -1)[0] || "YL";
      servers.push({ name: `${host[0].toUpperCase()}${host.slice(1)} ${s.reso}`, url, resolution: resolutionOf(s.reso), kind: "mp4" });
    }
  }
  const nav = (sel: string) => {
    const p = ylParams($(sel).attr("href"));
    return p?.episode ? YLP + ylEnc(p.series) + ylSep + ylEnc(p.episode) : undefined;
  };
  const title = clean($("title").text()).replace(/^Nonton\s+/i, "").replace(/\s+Sub Indo[\s\S]*$/i, "");
  // direct files double as downloads
  const byReso = new Map<string, { host: string; url: string }[]>();
  servers.forEach((s) => byReso.set(s.resolution, [...(byReso.get(s.resolution) || []), { host: s.name.split(" ")[0], url: s.url }]));
  return {
    slug: YLP + id,
    title: title || episode,
    animeSlug: YLP + ylEnc(series),
    prev: nav("#ylBtnPrev"),
    next: nav("#ylBtnNext"),
    servers,
    downloads: byReso.size
      ? [{ format: "MP4", qualities: [...byReso.entries()].sort(([a], [b]) => parseInt(a) - parseInt(b)).map(([quality, links]) => ({ quality, links })) }]
      : [],
  };
}

/**
 * "ao-ashi-s2-episode-7" → { title: "ao ashi s2", number: "7" }
 * "suzume-no-tojimari-movie" → { title: "suzume no tojimari", number: "1" }
 */
export function parseEpisodeSlug(slug: string) {
  const bare = slug.replace(/^(kn|od|op|yl)--/, "");
  const m = bare.match(/^(.*?)-episode-([\d.]+)/i);
  if (m) return { title: m[1].replace(/-/g, " "), number: m[2] };
  const title = bare
    .replace(/-(sub(title)?-indo(nesia)?|movie|ova|ona|special|bd|blu-?ray)$/gi, "")
    .replace(/-/g, " ")
    .trim();
  return title ? { title, number: "1" } : null;
}

/**
 * Extract season / part / cour discriminator so Season 1, Season 2, Part 2, OVA, etc.
 * are NEVER accidentally merged as duplicates.
 */
function seasonTag(title: string): string {
  const s = title
    .toLowerCase()
    .replace(/\b(\d+)(st|nd|rd|th)\s+season\b/g, " season $1 ")
    .replace(/\bs(\d+)\b/g, " season $1 ")
    .replace(/\b(ii|iii|iv)\b/g, (_, r: string) => ` season ${{ ii: 2, iii: 3, iv: 4 }[r]} `);
  const parts: string[] = [];
  const season = s.match(/\bseason\s+(\d+)\b/)?.[1];
  if (season && season !== "1") parts.push(`s${season}`);
  const part = s.match(/\bpart\s+(\d+)\b/)?.[1];
  if (part && part !== "1") parts.push(`p${part}`);
  const cour = s.match(/\bcour\s+(\d+)\b/)?.[1];
  if (cour && cour !== "1") parts.push(`c${cour}`);
  if (/\bova\b/.test(s)) parts.push("ova");
  if (/\bspecial\b/.test(s)) parts.push("sp");
  return parts.join("-");
}

/**
 * Normalized base title without season/release noise and romanization spelling drift
 * (e.g. "[Oshi no Ko] 3rd Season" -> "oshinoko", "Toumei" -> "tomei", "Koi wo" -> "koio").
 */
function baseTitleKey(title: string): string {
  return title
    .toLowerCase()
    // only strip known release tags inside brackets/parens — keep real titles like "[Oshi no Ko]"
    .replace(/[\[(]\s*(tv|bd|blu-?ray|batch|sub(\s*indo)?|uncensored|end|tamat|movie|ova|ona|special|\d{4})\s*[\])]/gi, " ")
    .replace(/\b(sub(title)?\s*indo(nesia)?|bd|blu-?ray|batch|uncensored|end|tamat|complete[d]?|hd|fhd|x26[45]|the\s+movie|movie|tv)\b/g, " ")
    .replace(/\b(\d+)(st|nd|rd|th)\s+season\b/g, " ")
    .replace(/\bseason\s+\d+\b/g, " ")
    .replace(/\bs\d+\b/g, " ")
    .replace(/\b(part|cour)\s+\d+\b/g, " ")
    .replace(/\b(ova|special)\b/g, " ")
    .replace(/ou/g, "o")
    .replace(/uu/g, "u")
    .replace(/\bwo\b/g, "o")
    .replace(/[^a-z0-9]+/g, "");
}

/**
 * Identity of a series across sources, ignoring release tags, quotes/brackets, and
 * spelling noise while keeping distinct seasons/parts separate.
 */
export function titleKey(title: string) {
  const base = baseTitleKey(title);
  const tag = seasonTag(title);
  return tag ? `${base}#${tag}` : base;
}

/**
 * Deduplicate anime cards from multiple scrapers into a single entry per series/season.
 * Catches exact matches, bracketed titles ("[Oshi no Ko]"), romanization drift, and
 * truncated titles ("Toumei na Yoru ni Kakeru" vs "Toumei na Yoru ni Kakeru Kimi to…").
 */
export function dedupeCards<T extends { title: string }>(cards: T[]): T[] {
  const kept: { card: T; base: string; tag: string }[] = [];
  for (const card of cards) {
    const base = baseTitleKey(card.title);
    if (!base) continue;
    const tag = seasonTag(card.title);
    const dup = kept.some((k) => {
      if (k.tag !== tag) return false;
      if (k.base === base) return true;
      const [short, long] = k.base.length <= base.length ? [k.base, base] : [base, k.base];
      // Truncated title prefix match (at least 12 chars so short unrelated titles never collide)
      return short.length >= 12 && long.startsWith(short);
    });
    if (!dup) kept.push({ card, base, tag });
  }
  return kept.map((k) => k.card);
}
