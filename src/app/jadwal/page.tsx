import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays } from "lucide-react";
import { DAY_NAMES, getWeekSchedule, todayWIB } from "@/lib/schedule";
import ScheduleCard from "@/components/ScheduleCard";
import SectionTitle from "@/components/SectionTitle";

export const metadata = {
  title: "Jadwal Rilis Anime",
  description: "Jadwal tayang anime musim ini per hari (WIB). Nonton episode terbarunya sub Indo di ReinNime.",
  alternates: { canonical: "/jadwal" },
};

// Monday-first order for the tabs
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ hari?: string }> }) {
  const { hari } = await searchParams;
  const today = todayWIB();
  const day = hari !== undefined && /^[0-6]$/.test(hari) ? Number(hari) : today;

  return (
    <>
      <SectionTitle title="Jadwal Rilis" />
      <p className="muted -mt-2 mb-4 flex items-center gap-1.5 text-xs">
        <CalendarDays size={14} /> Jam tayang di Jepang, dikonversi ke WIB. Episode sub Indo biasanya tersedia beberapa jam setelahnya.
      </p>
      <div className="no-scrollbar h-scroll -mx-4 mb-5 flex gap-2 px-4 md:mx-0 md:px-0">
        {ORDER.map((d) => (
          <Link
            key={d}
            href={`/jadwal?hari=${d}`}
            scroll={false}
            replace
            className={`flex shrink-0 flex-col items-center rounded-2xl px-4 py-2 text-sm font-semibold transition ${
              d === day ? "bg-brand-500 text-white" : "surface-2 hover:text-brand-500"
            }`}
          >
            {DAY_NAMES[d]}
            <span className={`text-[10px] font-medium ${d === day ? "text-white/80" : "muted"}`}>{d === today ? "Hari ini" : " "}</span>
          </Link>
        ))}
      </div>
      <Suspense key={day} fallback={<Skeleton />}>
        <DayList day={day} />
      </Suspense>
    </>
  );
}

async function DayList({ day }: { day: number }) {
  const week = await getWeekSchedule().catch(() => null);
  const items = week?.[day] || [];
  if (!items.length) return <p className="muted py-16 text-center">Jadwal belum tersedia. Coba lagi nanti.</p>;
  return (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3 sm:gap-y-5 lg:grid-cols-5 xl:grid-cols-6">
      {items.map((s) => <ScheduleCard key={s.id} s={s} />)}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid animate-pulse grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i}>
          <div className="surface-2 aspect-[3/4] rounded-xl" />
          <div className="surface-2 mt-2 h-3 w-3/4 rounded" />
        </div>
      ))}
    </div>
  );
}
