import "server-only";
import { unstable_cache } from "next/cache";
import { odOngoing } from "@/lib/scraper";

/**
 * Weekly schedule built from the anime that are actually airing on our sources
 * (OtakuDesu's ongoing list carries each series' release day, latest episode and cover),
 * so every card leads to something watchable on ReinNime.
 */
export type ScheduleItem = {
  id: string;
  title: string;
  image: string;
  altSlug: string; // fallback-source slug (od--…) used when Samehadaku has no match
  episode?: string;
  date?: string;
};

export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DAY_INDEX: Record<string, number> = {
  minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};

async function buildWeek(): Promise<ScheduleItem[][]> {
  const week: ScheduleItem[][] = Array.from({ length: 7 }, () => []);
  for (const o of await odOngoing()) {
    const d = DAY_INDEX[o.day.toLowerCase().replace(/\s+/g, "")];
    if (d === undefined) continue;
    week[d].push({ id: o.slug, title: o.title, image: o.image, altSlug: o.slug, episode: o.episode, date: o.date });
  }
  return week;
}

/** This week's schedule by WIB weekday (0 = Minggu … 6 = Sabtu), cached 3 hours. */
export const getWeekSchedule = unstable_cache(buildWeek, ["ongoing-week-v2"], { revalidate: 3 * 3600 });

/** Today's weekday index in WIB. */
export function todayWIB() {
  return new Date(Date.now() + 7 * 3600_000).getUTCDay();
}
