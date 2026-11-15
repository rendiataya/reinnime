import Link from "next/link";
import { CheckCircle2, Clock, Play } from "lucide-react";
import { DONE_RATIO, EP_SECONDS, type HistView } from "@/lib/db";
import HistoryDelete from "./HistoryDelete";

export const fmtDur = (sec: number) => {
  const m = Math.round(sec / 60);
  if (m < 1) return "< 1 mnt";
  if (m < 60) return `±${m} mnt`;
  const h = Math.floor(m / 60);
  return `±${h} jam ${m % 60 ? `${m % 60} mnt` : ""}`.trim();
};
const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} hari lalu`;
  return new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
};

/** Watch history per series: last episode + progress, completed episodes and total time. */
export default function HistoryList({ items, own }: { items: HistView[]; own?: boolean }) {
  if (!items.length)
    return (
      <p className="surface-2 muted rounded-xl p-4 text-sm">
        {own ? "Belum ada riwayat. Mulai nonton episode apa pun dan progresnya tersimpan otomatis di sini." : "Belum ada riwayat nonton."}
      </p>
    );
  return (
    <ul className="space-y-2.5">
      {items.map((h) => {
        const pct = Math.min(100, Math.round((h.lastSec / EP_SECONDS) * 100));
        const done = h.lastSec >= EP_SECONDS * DONE_RATIO;
        return (
          <li key={h.animeSlug} className="surface-2 flex gap-3 rounded-2xl p-2.5 sm:p-3">
            <Link href={`/anime/${h.animeSlug}`} className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={h.image} alt="" referrerPolicy="no-referrer" className="aspect-[3/4] w-16 rounded-lg bg-black/20 object-cover sm:w-20" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2">
                <Link href={`/anime/${h.animeSlug}`} className="line-clamp-1 flex-1 text-sm font-bold hover:text-brand-500">{h.animeTitle}</Link>
                {own && <HistoryDelete animeSlug={h.animeSlug} title={h.animeTitle} />}
              </div>
              <p className="muted mt-0.5 text-xs">
                Terakhir: <b className="text-[var(--text)]">Episode {h.lastEp.number || "?"}</b> · {fmtDur(h.lastSec)} · {ago(h.updatedAt)}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div className={`h-full rounded-full ${done ? "bg-emerald-500" : "bg-brand-500"}`} style={{ width: `${Math.max(3, pct)}%` }} />
                </div>
                <span className="muted w-9 text-right text-[11px] tabular-nums">{pct}%</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                <span className="flex items-center gap-1 font-semibold text-emerald-500"><CheckCircle2 size={12} /> {h.completed} episode selesai</span>
                <span className="muted">{h.started} dibuka</span>
                <span className="muted flex items-center gap-1"><Clock size={12} /> {fmtDur(h.totalSec)} total</span>
                {own && (
                  <Link href={`/watch/${h.lastEp.slug}`} className="ml-auto flex items-center gap-1 rounded-full bg-brand-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-brand-600">
                    <Play size={11} fill="currentColor" /> Lanjut nonton
                  </Link>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
