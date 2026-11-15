import "server-only";
import * as cheerio from "cheerio";
import https from "node:https";
import { unstable_cache } from "next/cache";

export const BASE = (process.env.SAMEHADAKU_BASE || "https://v2.samehadaku.how").replace(/\/$/, "");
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
  servers: { name: string; url: string; resolution: string }[];
  downloads: DownloadGroup[];
};
export type BatchDetail = { slug: string; title: string; image: string; downloads: DownloadGroup[] };

type $T = cheerio.CheerioAPI;

/**
 * Uses node:https instead of global fetch: Cloudflare on the source site challenges
 * undici's (fetch) TLS/HTTP fingerprint but lets the classic https client through.
 */
function httpGet(url: string, redirects = 3, timeout = 15000): Promise<{ status: number; body: string }> {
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
        res.on("end", () => resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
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

/**
 * Server-side health check for an embed URL (cached 30 min). Returns false only when the
 * host clearly says the file is gone; timeouts/unknowns count as alive so we never hide a
 * working server. Player still has client-side fallback for anything this can't detect.
 */
export const isEmbedAlive = (url: string) =>
  unstable_cache(
    async () => {
      try {
        const r = await httpGet(url, 3, 5000);
        if (r.status === 404 || r.status === 410) return false;
        if (r.status >= 500) return false;
        return !DEAD_RE.test(r.body.slice(0, 20000));
      } catch {
        return true;
      }
    },
    ["embed-alive", url],
    { revalidate: 1800 },
  )();

/** "Mega 480p" -> "480p"; names without a resolution are grouped as "Auto". */
export function resolutionOf(name: string) {
  return name.match(/(\d{3,4})p/i)?.[1] ? `${name.match(/(\d{3,4})p/i)![1]}p` : "Auto";
}

function slugOf(href = "") {
  try {
    const p = new URL(href, BASE).pathname.split("/").filter(Boolean);
    return p[p.length - 1] || "";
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
  const $ = await load(`/anime/${encodeURIComponent(slug)}/`, 900);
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
  const $ = await load(`/${encodeURIComponent(slug)}/`, 1800);
  if (!$) return null;
  const servers: EpisodeDetail["servers"] = [];
  $(".east_player_option").each((_, el) => {
    const embed = $(el).attr("data-embed") || "";
    const src = cheerio.load(embed)("iframe").attr("src") || $(el).attr("data-url") || "";
    const name = clean($(el).text()) || `Server ${servers.length + 1}`;
    if (src.startsWith("http")) servers.push({ name, url: src, resolution: resolutionOf(name) });
  });
  if (!servers.length) {
    const src = $("#pembed iframe").attr("src");
    if (src) servers.push({ name: "Default", url: src, resolution: "Auto" });
  }
  const navHref = (sel: string) => {
    const a = $(sel).find("a").not(".nonex").first();
    const h = a.attr("href");
    return h && h !== "#" ? slugOf(h) : undefined;
  };
  return {
    slug,
    title: clean($("h1").first().text()) || slug.replace(/-/g, " "),
    animeSlug: navHref(".nvs.nvsc"),
    prev: navHref(".nvs:not(.nvsc):not(.rght)"),
    next: navHref(".nvs.rght"),
    servers,
    downloads: parseDownloads($),
  };
}

export async function getBatch(slug: string): Promise<BatchDetail | null> {
  const $ = await load(`/batch/${encodeURIComponent(slug)}/`, 3600);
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
