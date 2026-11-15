"use client";
import Link from "next/link";
import { ArrowRight, Megaphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Announcement, AnnTone } from "@/lib/db";

const KEY = "reinnime-ann-dismissed";

export const TONE_STYLE: Record<AnnTone, { label: string; box: string; btn: string }> = {
  brand: { label: "Warna tema", box: "bg-brand-500 text-white", btn: "bg-white text-black" },
  info: { label: "Biru", box: "bg-gradient-to-r from-sky-600 to-blue-600 text-white", btn: "bg-white text-blue-700" },
  success: { label: "Hijau", box: "bg-gradient-to-r from-emerald-600 to-teal-600 text-white", btn: "bg-white text-emerald-700" },
  warning: { label: "Kuning", box: "bg-gradient-to-r from-amber-400 to-orange-500 text-black", btn: "bg-black text-white" },
  danger: { label: "Merah", box: "bg-gradient-to-r from-rose-600 to-red-600 text-white", btn: "bg-white text-red-700" },
  promo: { label: "Promo (ungu-pink)", box: "bg-gradient-to-r from-violet-600 via-fuchsia-600 to-pink-500 text-white", btn: "bg-white text-fuchsia-700" },
};

function Action({ a, className, children }: { a: Announcement; className: string; children: React.ReactNode }) {
  if (!a.linkUrl) return <div className={className}>{children}</div>;
  const external = /^https?:\/\//.test(a.linkUrl);
  return external ? (
    <a href={a.linkUrl} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
  ) : (
    <Link href={a.linkUrl} className={className}>{children}</Link>
  );
}

/** One announcement card. Also used as the live preview in the dashboard. */
export function AnnouncementCard({ a, onClose }: { a: Announcement; onClose?: () => void }) {
  const t = TONE_STYLE[a.tone] || TONE_STYLE.brand;
  const close = onClose && a.dismissible && (
    <button
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }}
      aria-label="Tutup pengumuman"
      className="absolute right-2.5 top-2.5 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/30 text-white backdrop-blur transition hover:bg-black/50"
    >
      <X size={15} />
    </button>
  );

  if (a.image && a.imageOnly) {
    return (
      <div className="relative">
        <Action a={a} className="block overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.image} alt={a.title || "Pengumuman"} className="max-h-[260px] w-full object-cover" />
        </Action>
        {close}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl ${t.box}`}>
      <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
      <div className={`relative flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5 ${a.dismissible && onClose ? "pr-12" : ""}`}>
        {a.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.image} alt="" className="h-32 w-full shrink-0 rounded-xl object-cover sm:h-24 sm:w-40" />
        ) : (
          <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/20 sm:grid"><Megaphone size={20} /></span>
        )}
        <div className="min-w-0 flex-1">
          {a.title && <h2 className="text-base font-extrabold leading-snug sm:text-lg">{a.title}</h2>}
          {a.body && <p className="mt-0.5 whitespace-pre-line text-sm opacity-90">{a.body}</p>}
        </div>
        {a.linkUrl && (
          <Action a={a} className={`flex shrink-0 items-center justify-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-bold sm:self-center ${t.btn}`}>
            {a.linkText || "Lihat"} <ArrowRight size={15} />
          </Action>
        )}
      </div>
      {close}
    </div>
  );
}

export default function AnnouncementBar({ items }: { items: Announcement[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => {
    try { setHidden(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch {}
  }, []);
  const dismiss = (id: string) => {
    const next = [...hidden, id];
    setHidden(next);
    try { localStorage.setItem(KEY, JSON.stringify(next.slice(-50))); } catch {}
  };
  const shown = items.filter((a) => !hidden.includes(a.id));
  if (!shown.length) return null;
  return (
    <div className="space-y-3">
      {shown.map((a) => <AnnouncementCard key={a.id} a={a} onClose={() => dismiss(a.id)} />)}
    </div>
  );
}
