"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const INTERVAL = 60_000;

/** True while refreshing could disrupt the user (typing, a menu/dialog is open, etc). */
function busy() {
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) {
    // a focused search box with nothing typed is fine to refresh under
    if (!(el instanceof HTMLInputElement && el.type === "search" && !el.value)) return true;
  }
  if (document.querySelector('[role="dialog"], [data-busy]')) return true;
  return !!window.getSelection()?.toString(); // user is selecting text
}

/**
 * Polls /api/version once a minute. When shared data changed (new comments, names,
 * levels, announcements…) it calls router.refresh(), which re-renders server data
 * in place: no full reload, no scroll jump, and client state — including a playing
 * video — is kept. Skips while the tab is hidden or the user is busy, and retries soon.
 */
export default function AutoRefresh() {
  const router = useRouter();
  const seen = useRef<number | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    let stop = false;

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { v } = (await r.json()) as { v: number };
        if (seen.current === null) { seen.current = v; return; }
        if (v !== seen.current) pending.current = true;
        if (pending.current && !busy()) {
          seen.current = v;
          pending.current = false;
          router.refresh();
        }
      } catch {}
    };

    check();
    const t = setInterval(check, INTERVAL);
    // a pending update waits for the user to stop typing / close the menu
    const retry = setInterval(() => { if (pending.current && !stop) check(); }, 5_000);
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stop = true; clearInterval(t); clearInterval(retry); document.removeEventListener("visibilitychange", onVis); };
  }, [router]);

  return null;
}
