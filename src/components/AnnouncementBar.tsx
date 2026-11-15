"use client";
import Link from "next/link";
import { ArrowRight, Gift, Megaphone, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { claimAnnouncementGiftAction } from "@/lib/actions";
import type { Announcement, AnnTone, Banner, Tag } from "@/lib/db";
import TagChip, { bannerStyle } from "./TagChip";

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

export type AnnGift = { remaining: number; claimed: boolean; claims: number };
export type AnnCatalog = { tags: Record<string, Tag>; banners: Record<string, Banner> };

/** Gift box inside an announcement: shows the item, stock and a Claim button. */
function GiftClaim({ a, state, catalog, authed, preview }: { a: Announcement; state?: AnnGift; catalog?: AnnCatalog; authed?: boolean; preview?: boolean }) {
  const router = useRouter();
  const [s, setS] = useState(state || { remaining: a.gift!.total || -1, claimed: false, claims: 0 });
  useEffect(() => { if (state) setS(state); }, [state]);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const g = a.gift!;
  const banner = g.kind === "banner" ? catalog?.banners[g.itemId] : undefined;
  const tag = g.kind === "tag" ? catalog?.tags[g.itemId] : undefined;
  const limited = g.total > 0;
  const empty = limited && s.remaining <= 0;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-black/25 p-2.5 ring-1 ring-inset ring-white/20 sm:mt-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-400 text-black"><Gift size={18} /></span>
      <div className="min-w-0 flex-1 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 font-semibold">
          Hadiah:
          {banner && <><span className="h-4 w-10 rounded" style={bannerStyle(banner)} /> Banner “{banner.name}”</>}
          {tag && <TagChip tag={tag} />}
          {!banner && !tag && <span className="opacity-80">{g.kind === "tag" ? "Tag" : "Banner"}</span>}
        </div>
        <p className="mt-0.5 opacity-80">
          {limited ? `Sisa ${Math.max(0, s.remaining)} dari ${g.total}` : `Tak terbatas · ${s.claims} sudah klaim`}
          {msg && ` · ${msg}`}
        </p>
      </div>
      <button
        disabled={preview || pending || s.claimed || empty}
        onClick={() => {
          if (!authed) return router.push("/login");
          start(async () => {
            const r = await claimAnnouncementGiftAction(a.id);
            if (r.ok) { setS((x) => ({ remaining: r.remaining, claimed: true, claims: x.claims + 1 })); setMsg("Berhasil diklaim! 🎉"); router.refresh(); }
            else setMsg(r.error);
          });
        }}
        className="shrink-0 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-bold text-black transition hover:bg-amber-300 disabled:bg-white/40 disabled:text-black/60"
      >
        {s.claimed ? "Sudah diklaim" : empty ? "Habis" : "Klaim"}
      </button>
    </div>
  );
}

/** One announcement card. Also used as the live preview in the dashboard. */
export function AnnouncementCard({
  a, onClose, gift, catalog, authed, preview,
}: { a: Announcement; onClose?: () => void; gift?: AnnGift; catalog?: AnnCatalog; authed?: boolean; preview?: boolean }) {
  const t = TONE_STYLE[a.tone] || TONE_STYLE.brand;
  const giftBox = a.gift ? <GiftClaim a={a} state={gift} catalog={catalog} authed={authed} preview={preview} /> : null;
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
        {giftBox && <div className="absolute inset-x-2.5 bottom-2.5 text-white">{giftBox}</div>}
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
          {giftBox && <div className="mt-3">{giftBox}</div>}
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

/**
 * Closing an announcement only hides it for the current visit of the home page —
 * it shows again whenever the user comes back to Home or reopens the site.
 */
export default function AnnouncementBar({
  items, gifts = {}, catalog, authed,
}: { items: Announcement[]; gifts?: Record<string, AnnGift>; catalog?: AnnCatalog; authed?: boolean }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const dismiss = (id: string) => setHidden((h) => [...h, id]);
  const shown = items.filter((a) => !hidden.includes(a.id));
  if (!shown.length) return null;
  return (
    <div className="space-y-3">
      {shown.map((a) => (
        <AnnouncementCard key={a.id} a={a} onClose={() => dismiss(a.id)} gift={gifts[a.id]} catalog={catalog} authed={authed} />
      ))}
    </div>
  );
}
