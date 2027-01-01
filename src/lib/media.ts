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
  let names: string[] = [];
  let mediaAnimeSlug = cleanSlug;
  let folder = path.join(ROOT, mediaAnimeSlug, `episode-${number}`);
  try { names = await readdir(folder); } catch {
    // Continue to accept folders created with the old source-prefixed slug.
    if (cleanSlug === animeSlug) return [];
    mediaAnimeSlug = animeSlug;
    folder = path.join(ROOT, animeSlug, `episode-${number}`);
    try { names = await readdir(folder); } catch { return []; }
  }
  return QUALITY.flatMap((quality) => {
    const filename = names.find((n) => n.toLowerCase() === `${quality}.mp4` || n.toLowerCase() === `${quality}.webm` || n.toLowerCase() === `${quality}.mkv`);
    return filename ? [{ name: `ReinNime ${quality}`, url: `/api/media/${encodeURIComponent(mediaAnimeSlug)}/episode-${number}/${encodeURIComponent(filename)}`, resolution: quality, kind: "mp4" as const }] : [];
  });
}

export const mediaRoot = ROOT;
