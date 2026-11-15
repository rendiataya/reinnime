"use client";
import { useEffect } from "react";
import { watchBeatAction } from "@/lib/actions";

/**
 * Sends a heartbeat every minute while the watch page is visible. The server credits
 * watch time (XP) and records history + per-episode progress for this episode.
 */
export default function WatchTracker({ ep }: { ep: { slug: string; animeSlug?: string; title: string } }) {
  useEffect(() => {
    const beat = () => { if (document.visibilityState === "visible") watchBeatAction(ep).catch(() => {}); };
    beat();
    const t = setInterval(beat, 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ep.slug]);
  return null;
}
