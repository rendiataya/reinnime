"use client";
import { Heart, Share2, Bookmark, BookmarkCheck, Check, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toggleFavoriteAction, toggleLikeAction, toggleWatchlistAction } from "@/lib/actions";
import { useDialog } from "./Dialog";

const pill =
  "surface bordered flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition hover:border-brand-500 disabled:opacity-60";

export function LikeButton({
  target, count, liked, authed, meta,
}: {
  target: string; count: number; liked: boolean; authed: boolean;
  meta?: { animeSlug?: string; title?: string; image?: string };
}) {
  const router = useRouter();
  const [s, setS] = useState({ count, liked });
  useEffect(() => setS({ count, liked }), [count, liked]);
  const [pending, start] = useTransition();
  return (
    <button
      className={`${pill} ${s.liked ? "border-brand-500 text-brand-500" : ""}`}
      disabled={pending}
      onClick={() => {
        if (!authed) return router.push("/login");
        setS((p) => ({ liked: !p.liked, count: p.count + (p.liked ? -1 : 1) }));
        start(async () => setS(await toggleLikeAction(target, meta)));
      }}
    >
      <Heart size={17} className={s.liked ? "fill-brand-500" : ""} /> {s.count} Suka
    </button>
  );
}

export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className={pill}
      onClick={async () => {
        const url = location.href;
        if (navigator.share) {
          try { await navigator.share({ title, url }); } catch {}
          return;
        }
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check size={17} /> : <Share2 size={17} />} {copied ? "Link disalin" : "Bagikan"}
    </button>
  );
}

export function FavoriteButton({
  item, on: initial, authed,
}: { item: { slug: string; title: string; image: string }; on: boolean; authed: boolean }) {
  const router = useRouter();
  const dialog = useDialog();
  const [on, setOn] = useState(initial);
  useEffect(() => setOn(initial), [initial]);
  const [pending, start] = useTransition();
  return (
    <button
      className={`${pill} ${on ? "border-amber-400 bg-amber-400 !text-black" : ""}`}
      disabled={pending}
      onClick={() => {
        if (!authed) return router.push("/login");
        setOn(!on);
        start(async () => {
          const r = await toggleFavoriteAction(item);
          if (r.ok) setOn(r.on);
          else { setOn(on); dialog.alert({ title: "Tidak bisa menambah favorit", message: r.error }); }
        });
      }}
    >
      <Star size={17} className={on ? "fill-black" : ""} /> {on ? "Favorit" : "Favoritkan"}
    </button>
  );
}

export function WatchlistButton({
  item, saved, authed,
}: { item: { slug: string; title: string; image: string }; saved: boolean; authed: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(saved);
  useEffect(() => setOn(saved), [saved]);
  const [pending, start] = useTransition();
  return (
    <button
      className={`${pill} ${on ? "border-brand-500 bg-brand-500 !text-white" : ""}`}
      disabled={pending}
      onClick={() => {
        if (!authed) return router.push("/login");
        setOn(!on);
        start(async () => setOn(await toggleWatchlistAction(item)));
      }}
    >
      {on ? <BookmarkCheck size={17} /> : <Bookmark size={17} />} {on ? "Di Watchlist" : "Watchlist"}
    </button>
  );
}
