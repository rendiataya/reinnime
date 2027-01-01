import "server-only";
import { readdir } from "node:fs/promises";
import path from "node:path";
import type { EpisodeDetail } from "@/lib/scraper";

const ROOT = process.env.REINNIME_MEDIA_DIR || "/srv/reinnime-media";
const QUALITY = ["1080p", "720p", "480p", "360p"] as const;
const safe = (s: string) => /^[a-z0-9][a-z0-9._-]{0,179}$/i.test(s);

/** Media folder convention: <anime-slug>/episode-<number>/<quality>.(mp4|webm|mkv) */
export async function getMediaServers(animeSlug: string | undefined, episodeSlug: string, title: string): Promise<EpisodeDetail["servers"]> {
  if (!animeSlug || !safe(animeSlug)) return [];
  const number =
    title.match(/\bEpisode\s*([\d.]+)/i)?.[1] ||
    episodeSlug.match(/(?:^|-)episode-([\d.]+)/i)?.[1] ||
    (/\bmovie\b/i.test(title) || /-movie$/i.test(episodeSlug) ? "1" : undefined);
  if (!number || !/^\d+(?:\.\d+)?$/.test(number)) return [];
  const cleanSlug = animeSlug.replace(/^(kn|sh|od|op|yl)--/, "");

  const candidates = [cleanSlug];
  if (cleanSlug !== animeSlug) candidates.push(animeSlug);

  // Also check prefix-matched folders (e.g. "toumei-na-yoru-ni-kakeru" <-> full subtitle slug)
  try {
    const dirs = (await readdir(ROOT)).filter((d) => !d.startsWith(".") && safe(d));
    const normClean = cleanSlug.toLowerCase();
    for (const d of dirs) {
      const nd = d.toLowerCase();
      if (candidates.includes(d)) continue;
      const [short, long] = nd.length <= normClean.length ? [nd, normClean] : [normClean, nd];
      if (short.length >= 12 && long.startsWith(short)) candidates.push(d);
    }
  } catch { /* mediaRoot not present */ }

  let names: string[] = [];
  let mediaAnimeSlug = "";
  for (const cand of candidates) {
    try {
      const list = await readdir(path.join(ROOT, cand, `episode-${number}`));
      if (list.some((n) => /^(1080p|720p|480p|360p)\.(mp4|webm|mkv)$/i.test(n))) {
        names = list;
        mediaAnimeSlug = cand;
        break;
      }
    } catch { /* try next candidate */ }
  }
  if (!mediaAnimeSlug) return [];

  const subFile = names.find((n) => n.toLowerCase() === "sub.vtt") || names.find((n) => n.toLowerCase().endsWith(".vtt"));
  const subtitle = subFile
    ? `/api/media/${encodeURIComponent(mediaAnimeSlug)}/episode-${number}/${encodeURIComponent(subFile)}`
    : undefined;

  return QUALITY.flatMap((quality) => {
    // Always prefer browser-ready .mp4 over .webm and .mkv
    const lower = names.map((n) => ({ orig: n, low: n.toLowerCase() }));
    const hit =
      lower.find((x) => x.low === `${quality}.mp4`) ||
      lower.find((x) => x.low === `${quality}.webm`) ||
      lower.find((x) => x.low === `${quality}.mkv`);
    return hit
      ? [{
          name: `ReinNime ${quality}`,
          url: `/api/media/${encodeURIComponent(mediaAnimeSlug)}/episode-${number}/${encodeURIComponent(hit.orig)}`,
          resolution: quality,
          kind: "mp4" as const,
          subtitle,
        }]
      : [];
  });
}

export const mediaRoot = ROOT;
