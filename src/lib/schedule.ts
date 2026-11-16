import "server-only";
import { unstable_cache } from "next/cache";

/**
 * Weekly airing schedule from AniList's public GraphQL API. Each entry is one episode with
 * its exact air time (unix), which we show in WIB (UTC+7) and group by WIB weekday.
 */
export type ScheduleItem = {
  id: string;
  title: string;
  altTitle?: string;
  image: string;
  timeWIB?: string; // "21:30"
  episode?: number;
  score?: number; // 0–10
  genres: string[];
};

export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const WIB = 7 * 3600_000;

type AniSchedule = {
  airingAt: number;
  episode: number;
  media: {
    id: number;
    isAdult: boolean;
    countryOfOrigin?: string;
    title: { romaji: string; english: string | null };
    coverImage: { extraLarge?: string; large?: string };
    averageScore: number | null;
    genres: string[];
  };
};

const QUERY = `query ($page: Int, $from: Int, $to: Int) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
      airingAt episode
      media { id isAdult countryOfOrigin title { romaji english } coverImage { extraLarge large } averageScore genres }
    }
  }
}`;

async function fetchRange(from: number, to: number): Promise<AniSchedule[]> {
  const out: AniSchedule[] = [];
  for (let page = 1; page <= 6; page++) {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { page, from, to } }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store", // the whole week is cached below with unstable_cache
    }).catch(() => null);
    if (!res?.ok) break;
    const j = (await res.json()) as { data?: { Page?: { pageInfo?: { hasNextPage?: boolean }; airingSchedules?: AniSchedule[] } } };
    out.push(...(j.data?.Page?.airingSchedules || []));
    if (!j.data?.Page?.pageInfo?.hasNextPage) break;
  }
  return out;
}

/** Monday 00:00 WIB of the current week, as unix seconds. */
function weekStart(now = Date.now()) {
  const wib = new Date(now + WIB);
  const day = wib.getUTCDay(); // 0 = Sunday
  const sinceMonday = (day + 6) % 7;
  const mid = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) - sinceMonday * 86400_000;
  return Math.floor((mid - WIB) / 1000);
}

async function buildWeek(start: number): Promise<ScheduleItem[][]> {
  const list = await fetchRange(start, start + 7 * 86400);
  const week: ScheduleItem[][] = Array.from({ length: 7 }, () => []);
  for (const s of list) {
    if (s.media.isAdult) continue;
    const d = new Date(s.airingAt * 1000 + WIB);
    week[d.getUTCDay()].push({
      id: `${s.media.id}-${s.episode}`,
      title: s.media.title.romaji,
      altTitle: s.media.title.english || undefined,
      image: s.media.coverImage.extraLarge || s.media.coverImage.large || "",
      timeWIB: `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`,
      episode: s.episode,
      score: s.media.averageScore ? s.media.averageScore / 10 : undefined,
      genres: s.media.genres || [],
    });
  }
  return week;
}

/** This week's schedule grouped by WIB weekday (0 = Minggu … 6 = Sabtu), cached 3 hours. */
export async function getWeekSchedule(): Promise<ScheduleItem[][]> {
  const start = weekStart();
  return unstable_cache(() => buildWeek(start), ["anilist-week", String(start)], { revalidate: 3 * 3600 })();
}

/** Today's weekday index in WIB. */
export function todayWIB() {
  return new Date(Date.now() + WIB).getUTCDay();
}
