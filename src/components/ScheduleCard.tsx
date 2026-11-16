import type { ScheduleItem } from "@/lib/schedule";

/** Opens the series on ReinNime: Samehadaku when it has it, otherwise the fallback source. */
export const goHref = (s: ScheduleItem) => `/go?q=${encodeURIComponent(s.title)}&alt=${encodeURIComponent(s.altSlug)}`;

/** Cover card for the schedule. Plain <a> (not Link) so /go can redirect server-side. */
export default function ScheduleCard({ s, className = "" }: { s: ScheduleItem; className?: string }) {
  return (
    <a href={goHref(s)} className={`group block ${className}`}>
      <div className="surface-2 relative aspect-[3/4] overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.image} alt={s.title} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
        {s.episode && (
          <span className="absolute right-1.5 top-1.5 rounded-md bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold text-white sm:text-[11px]">
            Ep {s.episode}
          </span>
        )}
        {s.date && <span className="absolute inset-x-1.5 bottom-1.5 truncate text-[10px] text-white/85 sm:text-[11px]">{s.date}</span>}
      </div>
      <h3 className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug group-hover:text-brand-500 sm:text-sm">{s.title}</h3>
    </a>
  );
}
