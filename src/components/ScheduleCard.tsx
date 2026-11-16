import { Clock, Star } from "lucide-react";
import type { ScheduleItem } from "@/lib/schedule";

export const goHref = (s: ScheduleItem) =>
  `/go?q=${encodeURIComponent(s.title)}${s.altTitle ? `&q2=${encodeURIComponent(s.altTitle)}` : ""}`;

/** Cover card for the airing schedule. Plain <a> (not Link) so /go can redirect server-side. */
export default function ScheduleCard({ s, className = "" }: { s: ScheduleItem; className?: string }) {
  return (
    <a href={goHref(s)} className={`group block ${className}`}>
      <div className="surface-2 relative aspect-[3/4] overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.image} alt={s.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
        {s.timeWIB && (
          <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-md bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white sm:text-[11px]">
            <Clock size={11} /> {s.timeWIB} WIB
          </span>
        )}
        <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-2 text-[10px] font-semibold text-white sm:text-[11px]">
          {s.episode && <span className="rounded bg-black/60 px-1.5 py-0.5">Ep {s.episode}</span>}
          {s.score && (
            <span className="flex items-center gap-0.5"><Star size={11} className="fill-yellow-400 text-yellow-400" /> {s.score.toFixed(1)}</span>
          )}
        </div>
      </div>
      <h3 className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug group-hover:text-brand-500 sm:text-sm">{s.title}</h3>
    </a>
  );
}
