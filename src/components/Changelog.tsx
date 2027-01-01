"use client";
import { CheckCircle2, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";

export const LATEST_VERSION = "v3.0";
const SEEN_KEY = "rn-changelog-seen";
const OPEN_EVENT = "rn-open-changelog";

type Release = {
  version: string;
  date: string;
  title: string;
  badge?: string;
  items: string[];
};

const RELEASES: Release[] = [
  {
    version: "v3.0",
    date: "Januari 2027",
    title: "Redesign Deep Obsidian & Streaming HD 720p/1080p",
    badge: "Terbaru",
    items: [
      "Tampilan baru Deep Obsidian (#0A0A0B) yang lebih gelap, bersih, borderless, dengan navigasi ikon ramping di sisi kiri.",
      "Perbaikan scraper HD: dukungan penuh 720p & 1080p direct MP4 (Pixeldrain, Filedon, & YLnime) + otomatis melengkapi server untuk movie dan anime lama.",
      "Filter otomatis server mati (404/Mega terhapus) & host yang memblokir iframe (seperti nova.storage).",
      "Halaman Watch baru dengan tombol kualitas 1080p/720p/480p/360p langsung di bawah player, horizontal episode filmstrip, dan kartu Berikutnya.",
      "Halaman Detail Anime dengan kolom dossier sticky di kiri dan daftar episode 2 kolom dengan progress bar.",
      "Riwayat Pencarian (dropdown saat mengetik & halaman Cari) + search bar mobile yang lebih besar.",
    ],
  },
  {
    version: "v2.5",
    date: "Desember 2026",
    title: "Pemutar Kustom & Watch Streak",
    items: [
      "Pemutar video bawaan ReinNime untuk MP4 langsung (kontrol kecepatan, lewati intro +85 detik, resume otomatis, gesture double-tap).",
      "Watch Streak harian (WIB) & sistem XP (10 XP/menit menonton, 5 XP/komentar).",
    ],
  },
];

/** Trigger button to open the Changelog popup from anywhere (Sidebar / Topbar). */
export function ChangelogTrigger({ compact }: { compact?: boolean }) {
  const [hasNew, setHasNew] = useState(false);

  useEffect(() => {
    try {
      setHasNew(localStorage.getItem(SEEN_KEY) !== LATEST_VERSION);
    } catch {
      /* ignore */
    }
    const onSeen = () => setHasNew(false);
    window.addEventListener("rn-changelog-read", onSeen);
    return () => window.removeEventListener("rn-changelog-read", onSeen);
  }, []);

  const open = () => window.dispatchEvent(new Event(OPEN_EVENT));

  return (
    <button
      type="button"
      onClick={open}
      title="Changelog · Apa yang baru"
      aria-label="Lihat Changelog"
      className={`relative grid place-items-center rounded-lg transition ${
        compact
          ? "surface-2 h-8 w-8 text-[var(--muted)] hover:text-brand-500"
          : "muted h-9 w-9 hover:surface-2 hover:text-[var(--text)]"
      }`}
    >
      <Sparkles size={compact ? 15 : 17} strokeWidth={1.9} />
      {hasNew && (
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand-500" />
      )}
    </button>
  );
}

/** Global Changelog popup modal: auto-shows once per version, and opens on demand via ChangelogTrigger. */
export default function ChangelogModal() {
  const [open, setOpen] = useState(false);

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(SEEN_KEY, LATEST_VERSION);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event("rn-changelog-read"));
  };

  useEffect(() => {
    try {
      if (localStorage.getItem(SEEN_KEY) !== LATEST_VERSION) {
        const t = setTimeout(() => setOpen(true), 600);
        return () => clearTimeout(t);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-title"
      onClick={close}
    >
      <div
        className="surface w-full max-w-lg animate-[dlg-in_.18s_ease-out] overflow-hidden rounded-xl shadow-2xl ring-1 ring-[var(--border)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-brand-500/15 text-brand-500">
              <Sparkles size={16} />
            </span>
            <div>
              <h2 id="changelog-title" className="text-base font-extrabold tracking-tight">
                Changelog ReinNime
              </h2>
              <p className="muted text-[11px] font-medium">Pembaruan &amp; perbaikan terbaru</p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Tutup changelog"
            className="surface-2 muted grid h-8 w-8 place-items-center rounded-md transition hover:text-[var(--text)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Releases list */}
        <div className="max-h-[65vh] space-y-5 overflow-y-auto px-5 pb-5">
          {RELEASES.map((rel) => (
            <section key={rel.version} className="surface-2 rounded-lg p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-brand-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
                  {rel.version}
                </span>
                {rel.badge && (
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                    {rel.badge}
                  </span>
                )}
                <span className="muted ml-auto text-[11px] font-medium">{rel.date}</span>
              </div>
              <h3 className="mt-2 text-sm font-bold">{rel.title}</h3>
              <ul className="mt-2.5 space-y-2">
                {rel.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text)]/90">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-brand-500" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3">
          <button
            type="button"
            onClick={close}
            className="rounded-md bg-brand-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-600"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
