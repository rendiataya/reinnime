"use client";
import { useEffect } from "react";
import { watchBeatAction } from "@/lib/actions";

/** Sends a heartbeat every minute while the watch page is visible; the server credits watch time. */
export default function WatchTracker() {
  useEffect(() => {
    const beat = () => { if (document.visibilityState === "visible") watchBeatAction().catch(() => {}); };
    beat();
    const t = setInterval(beat, 60_000);
    return () => clearInterval(t);
  }, []);
  return null;
}
