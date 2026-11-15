import "server-only";
import { getAnimeLikeCounts } from "@/lib/db";
import type { Card } from "@/lib/scraper";

/** Attach ReinNime user-like counts to cards (episode cards use their parent anime). */
export async function withLikes(cards: Card[]): Promise<Card[]> {
  const key = (c: Card) => (c.kind === "anime" ? c.slug : c.animeSlug);
  const slugs = [...new Set(cards.map(key).filter((s): s is string => !!s))];
  const counts = await getAnimeLikeCounts(slugs).catch(() => ({}) as Record<string, number>);
  return cards.map((c) => {
    const k = key(c);
    return k ? { ...c, likes: counts[k] ?? 0 } : c;
  });
}
