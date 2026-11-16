import type { MetadataRoute } from "next";
import { GENRES, getAnimeList } from "@/lib/scraper";
import { SITE_URL } from "@/lib/site";

// rebuilt at most once an hour
export const revalidate = 3600;

/**
 * Sitemap for search engines: main pages, every genre, and the most popular / most
 * recently updated anime (a few hundred titles), so Google can discover them.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "hourly", priority: 1, lastModified: now },
    { url: `${SITE_URL}/latest`, changeFrequency: "hourly", priority: 0.9, lastModified: now },
    { url: `${SITE_URL}/anime`, changeFrequency: "daily", priority: 0.8, lastModified: now },
    { url: `${SITE_URL}/genre`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/batch`, changeFrequency: "daily", priority: 0.6 },
    { url: `${SITE_URL}/jadwal`, changeFrequency: "daily", priority: 0.7 },
    ...GENRES.map((g) => ({ url: `${SITE_URL}/genre/${g.slug}`, changeFrequency: "daily" as const, priority: 0.5 })),
  ];

  const lists = await Promise.allSettled([
    ...[1, 2, 3, 4, 5].map((page) => getAnimeList({ order: "popular", page })),
    ...[1, 2, 3].map((page) => getAnimeList({ order: "update", page })),
  ]);
  const seen = new Set<string>();
  for (const r of lists) {
    if (r.status !== "fulfilled") continue;
    for (const c of r.value.items) {
      if (c.kind !== "anime" || seen.has(c.slug)) continue;
      seen.add(c.slug);
      pages.push({ url: `${SITE_URL}/anime/${c.slug}`, changeFrequency: "daily", priority: 0.7 });
    }
  }
  return pages;
}
