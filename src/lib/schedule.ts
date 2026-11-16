import "server-only";

/**
 * Weekly airing schedule from Jikan (public MyAnimeList API). Broadcast times are given in
 * JST; we convert them to WIB (UTC+7, i.e. JST − 2h), which can move a show to the
 * previous day, so the whole week is fetched and regrouped by WIB day.
 */
export type ScheduleItem = {
  id: number;
  title: string;
  altTitle?: string;
  image: string;
  timeWIB?: string; // "21:30"
  score?: number;
  episodes?: number;
  genres: string[];
};

const JIKAN_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

type JikanAnime = {
  mal_id: number;
  title: string;
  title_english?: string | null;
  images?: { webp?: { large_image_url?: string; image_url?: string }; jpg?: { large_image_url?: string; image_url?: string } };
  broadcast?: { day?: string | null; time?: string | null; timezone?: string | null };
  score?: number | null;
  episodes?: number | null;
  genres?: { name: string }[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchDay(day: string): Promise<JikanAnime[]> {
  const out: JikanAnime[] = [];
  for (let page = 1; page <= 3; page++) {
    let res: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await fetch(`https://api.jikan.moe/v4/schedules?filter=${day}&sfw=true&limit=25&page=${page}`, {
        next: { revalidate: 6 * 3600 },
        headers: { Accept: "application/json" },
      }).catch(() => null);
      if (res && res.status !== 429) break;
      await sleep(1200); // Jikan rate limit: ~3 req/s
    }
    if (!res?.ok) break;
    const j = (await res.json()) as { data: JikanAnime[]; pagination?: { has_next_page?: boolean } };
    out.push(...(j.data || []));
    if (!j.pagination?.has_next_page) break;
    await sleep(400);
  }
  return out;
}

/** JST "HH:MM" on a JST weekday → [WIB weekday index (0=Sun), "HH:MM"] */
function toWIB(dayIdx: number, time?: string | null): [number, string | undefined] {
  if (!time || !/^\d{1,2}:\d{2}$/.test(time)) return [dayIdx, undefined];
  const [h, m] = time.split(":").map(Number);
  let wh = h - 2;
  let d = dayIdx;
  if (wh < 0) { wh += 24; d = (d + 6) % 7; }
  return [d, `${String(wh).padStart(2, "0")}:${String(m).padStart(2, "0")}`];
}

/** Whole week grouped by WIB day index (0 = Minggu … 6 = Sabtu), each sorted by time. */
export async function getWeekSchedule(): Promise<ScheduleItem[][]> {
  const week: ScheduleItem[][] = Array.from({ length: 7 }, () => []);
  const seen = new Set<number>();
  for (let i = 0; i < 7; i++) {
    const list = await fetchDay(JIKAN_DAYS[i]).catch(() => []);
    for (const a of list) {
      if (seen.has(a.mal_id)) continue;
      seen.add(a.mal_id);
      const [d, timeWIB] = toWIB(i, a.broadcast?.time);
      week[d].push({
        id: a.mal_id,
        title: a.title,
        altTitle: a.title_english || undefined,
        image: a.images?.webp?.large_image_url || a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || "",
        timeWIB,
        score: a.score || undefined,
        episodes: a.episodes || undefined,
        genres: (a.genres || []).map((g) => g.name),
      });
    }
  }
  for (const day of week) day.sort((x, y) => (x.timeWIB || "99").localeCompare(y.timeWIB || "99"));
  return week;
}

/** Today's weekday index in WIB. */
export function todayWIB() {
  return new Date(Date.now() + 7 * 3600_000).getUTCDay();
}
