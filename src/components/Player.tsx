"use client";
import { AlertTriangle, ChevronDown, Maximize, Minimize, RotateCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { probeServersAction } from "@/lib/actions";
import VideoPlayer from "./VideoPlayer";

type Server = { name: string; url: string; resolution: string; kind?: "iframe" | "mp4" };

/* ---- fullscreen + orientation helpers (with WebKit-prefixed fallbacks) ---- */
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> };

const fsElement = () => document.fullscreenElement || (document as FsDoc).webkitFullscreenElement || null;
const isTouch = () => window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;

async function lockLandscape() {
  try { await (screen.orientation as LockableOrientation)?.lock?.("landscape"); } catch { /* iOS / desktop: not supported */ }
}
function unlockOrientation() {
  try { screen.orientation?.unlock?.(); } catch {}
}
async function toggleFullscreen(el: HTMLElement | null) {
  if (!el) return;
  const d = document as FsDoc;
  if (fsElement()) {
    await (document.exitFullscreen?.() || d.webkitExitFullscreen?.())?.catch?.(() => {});
    return;
  }
  const t = el as FsEl;
  try {
    await (t.requestFullscreen ? t.requestFullscreen({ navigationUI: "hide" }) : t.webkitRequestFullscreen?.());
  } catch {
    // iPhone Safari can't fullscreen a <div>; fall back to the provider iframe's own fullscreen
    const f = el.querySelector("iframe") as FsEl | null;
    await (f?.requestFullscreen?.() || f?.webkitRequestFullscreen?.())?.catch?.(() => {});
  }
  if (isTouch()) lockLandscape();
}

const LOAD_TIMEOUT = 12000;

function Unavailable() {
  return (
    <div className="surface-2 grid aspect-video place-items-center rounded-2xl p-6 text-center">
      <div>
        <p className="font-bold">Streaming episode ini sedang tidak tersedia</p>
        <p className="muted mt-1 text-sm">Semua server video untuk episode ini sudah tidak aktif. Coba gunakan tombol Download di bawah.</p>
      </div>
    </div>
  );
}
const rank = (r: string) => (r === "Auto" ? 0 : parseInt(r)) || 0;

/**
 * Player that exposes only resolutions (360p/480p/…) to the user.
 * Each resolution may have several providers. A provider counts as failed when the
 * background health check says it's dead, its iframe doesn't load within LOAD_TIMEOUT,
 * or the user reports an error. We then try the next provider of the same resolution,
 * then step down to the next lower resolution.
 */
export default function Player({ servers, altHref }: { servers: Server[]; altHref?: string }) {
  const router = useRouter();
  const byRes = useMemo(() => {
    const m = new Map<string, Server[]>();
    for (const s of servers) m.set(s.resolution, [...(m.get(s.resolution) || []), s]);
    // within a resolution, direct files first: they play in ReinNime's own player
    for (const [r, list] of m) m.set(r, [...list.filter((s) => s.kind === "mp4"), ...list.filter((s) => s.kind !== "mp4")]);
    return m;
  }, [servers]);

  // start on a direct file if there is one (720p is the sweet spot: sharp, and the big
  // 1080p files are the first to hit free-host bandwidth limits), else the first server
  const startRes = useMemo(() => {
    const mp4 = new Set(servers.filter((s) => s.kind === "mp4").map((s) => s.resolution));
    return ["720p", "1080p", "480p", "360p"].find((r) => mp4.has(r)) || [...mp4][0] || servers[0]?.resolution;
  }, [servers]);

  // highest numeric first; "Auto" (unknown resolution) goes last as the final fallback
  const resolutions = useMemo(
    () => [...byRes.keys()].sort((a, b) => (a === "Auto" ? 1 : b === "Auto" ? -1 : rank(b) - rank(a))),
    [byRes],
  );

  const [res, setRes] = useState(servers[0]?.resolution ?? startRes);
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [dead, setDead] = useState<Set<string>>(new Set());
  const [exhausted, setExhausted] = useState(false); // every server failed and there's nowhere else to go
  const failed = useRef(new Set<string>());

  const current = res ? byRes.get(res)?.[idx] : undefined;

  /** move to next working provider; when a resolution runs out, step down to the next one */
  const fallback = (reason: string, from = current) => {
    if (from) failed.current.add(from.url);
    const start = Math.max(0, resolutions.indexOf(res!));
    const order = [...resolutions.slice(start), ...resolutions.slice(0, start)];
    for (const r of order) {
      const list = byRes.get(r) || [];
      const next = list.findIndex((s) => !failed.current.has(s.url));
      if (next >= 0) {
        setNotice(r === res ? `${reason} Mencoba provider lain…` : `${reason} Beralih ke ${r}.`);
        setRes(r);
        setIdx(next);
        setLoaded(false);
        return;
      }
    }
    // every server failed → quietly continue on the same episode from the other source
    if (altHref) {
      setNotice("Memuat ulang video…");
      router.replace(altHref);
      return;
    }
    setExhausted(true);
  };

  // background health check — runs after the player is already on screen
  useEffect(() => {
    let alive = true;
    // only iframe embeds are health-checked; direct MP4s report errors via the <video> element
    const embeds = servers.filter((s) => s.kind !== "mp4");
    if (!embeds.length) return;
    probeServersAction(embeds.map((s) => s.url))
      .then((ok) => {
        if (!alive) return;
        const d = new Set(embeds.filter((_, i) => ok[i] === false).map((s) => s.url));
        d.forEach((u) => failed.current.add(u));
        setDead(d);
      })
      .catch(() => {});
    return () => { alive = false; };
    // depend on the URLs, not the array identity — live refreshes pass a new array
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servers.map((s) => s.url).join("|")]);

  // if the provider we're on turned out dead, skip it right away
  useEffect(() => {
    if (current && dead.has(current.url)) fallback("Server sedang mati.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dead]);

  useEffect(() => {
    if (!current || loaded) return;
    const t = setTimeout(() => fallback("Server terlalu lama merespons."), LOAD_TIMEOUT);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.url, loaded]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  // Auto-landscape: whenever the player (our wrapper, or the provider's iframe via its own
  // fullscreen button) goes fullscreen on a phone/tablet, lock the screen to landscape;
  // release the lock when leaving fullscreen. Android supports this; iOS ignores it.
  const frameBox = useRef<HTMLDivElement>(null);
  const [isFs, setIsFs] = useState(false);
  // "F" toggles fullscreen for embedded players too (ReinNime's own player handles its keys).
  // Keys pressed while the provider's iframe has focus go to that iframe, not to us.
  const isMp4 = current?.kind === "mp4";
  useEffect(() => {
    if (isMp4) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "f" || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      toggleFullscreen(frameBox.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMp4]);
  useEffect(() => {
    const onChange = () => {
      const el = fsElement();
      const ours = !!el && !!frameBox.current && (el === frameBox.current || frameBox.current.contains(el));
      setIsFs(ours);
      if (ours && isTouch()) lockLandscape();
      else if (!el) unlockOrientation();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  if (!resolutions.length || !current)
    return <Unavailable />;
  if (exhausted) return <Unavailable />;

  const live = (r: string) => (byRes.get(r) || []).filter((s) => !dead.has(s.url));
  const pick = (r: string) => {
    failed.current = new Set(dead);
    const i = (byRes.get(r) || []).findIndex((s) => !dead.has(s.url));
    setRes(r);
    setIdx(Math.max(0, i));
    setLoaded(false);
    setOpen(false);
  };

  return (
    <div>
      <div ref={frameBox} className="group/frame relative aspect-video overflow-hidden rounded-2xl bg-black">
        {current.kind === "mp4" ? (
          // direct file → ReinNime's own player (custom controls, resume, skip intro…)
          <VideoPlayer
            key={current.url}
            src={current.url}
            resumeKey={typeof window === "undefined" ? "" : window.location.pathname}
            quality={{ current: res!, options: resolutions.filter((r) => live(r).length), onPick: pick }}
            isFullscreen={isFs}
            onFullscreen={() => toggleFullscreen(frameBox.current)}
            onLoaded={() => setLoaded(true)}
            onError={() => fallback("Video gagal dimuat.")}
          />
        ) : (
          <iframe
            key={current.url}
            src={current.url}
            onLoad={() => setLoaded(true)}
            className="absolute inset-0 h-full w-full"
            allowFullScreen
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            referrerPolicy="no-referrer"
          />
        )}
        {current.kind !== "mp4" && (
          // Some hosts' own fullscreen button is broken when embedded (e.g. Doodstream);
          // this one fullscreens our wrapper, which always works
          <button
            onClick={() => toggleFullscreen(frameBox.current)}
            aria-label="Layar penuh"
            title="Layar penuh (F)"
            className="absolute right-2 top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur transition hover:bg-brand-500 group-hover/frame:opacity-100 max-md:opacity-100"
          >
            {isFs ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>
        )}
        {!loaded && current.kind !== "mp4" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-brand-500" />
          </div>
        )}
        {notice && (
          <div className="absolute inset-x-3 top-3 rounded-lg bg-black/75 px-3 py-2 text-xs text-white backdrop-blur">{notice}</div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <button
            onClick={() => setOpen(!open)}
            className="flex items-center gap-2 rounded-full bg-brand-500 px-4 py-2 text-sm font-bold text-white"
          >
            Kualitas: {res} <ChevronDown size={16} className={open ? "rotate-180 transition" : "transition"} />
          </button>
          {open && (
            <div data-busy className="surface bordered absolute left-0 top-full z-20 mt-2 w-40 overflow-hidden rounded-xl border shadow-xl">
              {resolutions.filter((r) => live(r).length).map((r) => (
                <button
                  key={r}
                  onClick={() => pick(r)}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-brand-500/10 ${r === res ? "font-bold text-brand-500" : ""}`}
                >
                  {r}
                  <span className="muted text-xs">{live(r).length} server</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={() => toggleFullscreen(frameBox.current)}
          className="surface-2 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium hover:text-brand-500"
        >
          <Maximize size={15} /> Layar penuh
        </button>
        <button
          onClick={() => fallback("Server dilaporkan error.")}
          className="surface-2 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium hover:text-brand-500"
        >
          <AlertTriangle size={15} /> Video error? Ganti server
        </button>
        <span className="muted ml-auto hidden items-center gap-1 text-xs sm:flex">
          <RotateCw size={12} /> Server {idx + 1}/{byRes.get(res!)!.length}
        </span>
      </div>
    </div>
  );
}
