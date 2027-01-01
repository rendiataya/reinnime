"use client";
import {
  Check, FastForward, Gauge, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Settings, Subtitles, Volume1, Volume2, VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * ReinNime's own video player for direct MP4 servers.
 * - big centre play button, auto-hiding control bar, brand colours
 * - seek bar with buffered range + hover preview time
 * - ±10s buttons, "Lewati Intro" (+85s) in the first minutes
 * - speed + quality menu, volume, fullscreen (landscape lock is handled by the parent)
 * - phone: tap = show/hide controls, double-tap left/right = ∓10s
 * - keyboard: Space/K play, J/L or ←/→ seek, ↑/↓ volume, F fullscreen, M mute
 * - remembers where you stopped (per episode, this browser) and resumes there
 */
type Quality = { current: string; options: string[]; onPick: (r: string) => void };

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + `:${String(sec).padStart(2, "0")}`;
};
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const INTRO_SKIP = 85;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch {} },
};

export default function VideoPlayer({
  src, subtitle, resumeKey, quality, isFullscreen, onFullscreen, onLoaded, onError,
}: {
  src: string;
  subtitle?: string;
  resumeKey: string;
  quality: Quality;
  isFullscreen: boolean;
  onFullscreen: () => void;
  onLoaded: () => void;
  onError: () => void;
}) {
  const v = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLTrackElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [subsOn, setSubsOn] = useState(true);
  const [cues, setCues] = useState<string[]>([]);
  const [subSize, setSubSize] = useState<"sm" | "md" | "lg">("md");
  const [subBg, setSubBg] = useState<"outline" | "box">("outline");
  const [menu, setMenu] = useState<null | "main" | "speed" | "quality" | "subtitle">(null);
  const [show, setShow] = useState(true);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [toast, setToast] = useState("");
  const [ripple, setRipple] = useState<null | "l" | "r">(null);
  const hideT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTap = useRef(0);
  const key = `rn-pos:${resumeKey}`;

  /* ---------- controls visibility ---------- */
  const poke = useCallback(() => {
    setShow(true);
    clearTimeout(hideT.current);
    hideT.current = setTimeout(() => {
      if (v.current && !v.current.paused) { setShow(false); setMenu(null); }
    }, 2800);
  }, []);
  useEffect(() => {
    const sz = store.get("rn-sub-size");
    if (sz === "sm" || sz === "md" || sz === "lg") setSubSize(sz);
    const bg = store.get("rn-sub-bg");
    if (bg === "outline" || bg === "box") setSubBg(bg);
    return () => clearTimeout(hideT.current);
  }, []);

  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(""), 1600); };

  /* ---------- actions ---------- */
  const toggle = () => {
    const el = v.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
    poke();
  };
  const seekBy = (d: number) => {
    const el = v.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min((el.duration || 0) - 0.5, el.currentTime + d));
    flash(`${d > 0 ? "+" : "−"}${Math.abs(d)} detik`);
    poke();
  };
  const setVolume = (x: number) => {
    const el = v.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, x));
    el.muted = el.volume === 0;
  };
  const toggleMute = () => { if (v.current) v.current.muted = !v.current.muted; };
  const setRate = (r: number) => { if (v.current) v.current.playbackRate = r; setMenu(null); flash(`Kecepatan ${r}x`); };

  const posFromEvent = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    return { x: p * r.width, t: p * (dur || 0) };
  };
  const scrub = (clientX: number) => {
    if (!v.current || !dur) return;
    v.current.currentTime = posFromEvent(clientX).t;
  };

  /* ---------- video events ---------- */
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const saved = Number(store.get(key) || 0);
    const onMeta = () => {
      setDur(el.duration);
      if (saved > 10 && saved < el.duration - 30) {
        el.currentTime = saved;
        flash(`Lanjut dari ${fmt(saved)}`);
      }
      onLoaded();
    };
    const save = () => {
      if (!el.duration) return;
      if (el.currentTime > el.duration - 30) store.del(key); // finished → start over next time
      else if (el.currentTime > 10) store.set(key, String(Math.floor(el.currentTime)));
    };
    const onTime = () => {
      setTime(el.currentTime);
      if (el.buffered.length) setBuf(el.buffered.end(el.buffered.length - 1));
    };
    const id = setInterval(save, 5000);
    const h: [string, () => void][] = [
      ["loadedmetadata", onMeta],
      ["timeupdate", onTime],
      ["progress", onTime],
      ["play", () => setPlaying(true)],
      ["pause", () => { setPlaying(false); setShow(true); save(); }],
      ["waiting", () => setWaiting(true)],
      ["playing", () => setWaiting(false)],
      ["canplay", () => setWaiting(false)],
      ["volumechange", () => { setVol(el.volume); setMuted(el.muted); }],
      ["ratechange", () => setSpeed(el.playbackRate)],
      ["error", onError],
    ];
    h.forEach(([n, f]) => el.addEventListener(n, f));
    return () => { save(); clearInterval(id); h.forEach(([n, f]) => el.removeEventListener(n, f)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  /* ---------- custom WebVTT cue reader (consistent height & crisp outline across all browsers) ---------- */
  useEffect(() => {
    setCues([]);
    const el = v.current;
    if (!el || !subtitle) return;

    const cleanCue = (raw: string) =>
      raw
        .replace(/\{\\[^}]*\}/g, "") // strip ASS override tags like {\an8}
        .replace(/<\/?(?:b|i|u|c(?:\.[^>]*)?)>/gi, "")
        .trim();

    let attached: TextTrack | null = null;
    const onCueChange = () => {
      if (!attached?.activeCues) return setCues([]);
      const lines: string[] = [];
      for (let i = 0; i < attached.activeCues.length; i++) {
        const c = attached.activeCues[i] as VTTCue;
        const text = cleanCue(c.text || "");
        if (text) lines.push(text);
      }
      setCues(lines);
    };

    const bind = () => {
      const t = trackRef.current?.track || el.textTracks[0];
      if (!t || t === attached) return;
      if (attached) attached.removeEventListener("cuechange", onCueChange);
      attached = t;
      t.mode = "hidden"; // browser parses VTT & fires cuechange, we render the crisp overlay
      t.addEventListener("cuechange", onCueChange);
      onCueChange();
    };

    bind();
    const trEl = trackRef.current;
    trEl?.addEventListener("load", bind);
    el.textTracks.addEventListener("addtrack", bind);
    return () => {
      trEl?.removeEventListener("load", bind);
      el.textTracks.removeEventListener("addtrack", bind);
      if (attached) attached.removeEventListener("cuechange", onCueChange);
    };
  }, [src, subtitle]);

  /* ---------- keyboard (only when nothing else is focused for typing) ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      const map: Record<string, () => void> = {
        " ": toggle, k: toggle,
        j: () => seekBy(-10), l: () => seekBy(10),
        arrowleft: () => seekBy(-5), arrowright: () => seekBy(5),
        arrowup: () => { setVolume((v.current?.volume || 0) + 0.1); poke(); },
        arrowdown: () => { setVolume((v.current?.volume || 0) - 0.1); poke(); },
        f: onFullscreen, m: toggleMute,
      };
      if (map[k]) { e.preventDefault(); map[k](); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dur, onFullscreen]);

  /* ---------- taps / clicks on the picture ---------- */
  const onSurface = (e: React.PointerEvent<HTMLDivElement>) => {
    if (menu) { setMenu(null); return; }
    const touch = e.pointerType === "touch";
    const now = Date.now();
    const r = e.currentTarget.getBoundingClientRect();
    const side = e.clientX - r.left < r.width / 3 ? "l" : e.clientX - r.left > (r.width * 2) / 3 ? "r" : "c";
    if (now - lastTap.current < 300) {
      // double tap / double click
      lastTap.current = 0;
      if (side === "c" || !touch) { if (!touch) onFullscreen(); return; }
      seekBy(side === "l" ? -10 : 10);
      setRipple(side);
      setTimeout(() => setRipple(null), 450);
      return;
    }
    lastTap.current = now;
    if (touch) {
      // single tap: show/hide controls (play/pause via the big button)
      setTimeout(() => { if (lastTap.current === now) (show && playing ? setShow(false) : poke()); }, 300);
    } else {
      setTimeout(() => { if (lastTap.current === now) toggle(); }, 220);
    }
  };

  const VolIcon = muted || vol === 0 ? VolumeX : vol < 0.5 ? Volume1 : Volume2;
  const pct = dur ? (time / dur) * 100 : 0;
  const bufPct = dur ? (buf / dur) * 100 : 0;
  const visible = show || !playing || !!menu;
  const btn = "grid h-9 w-9 place-items-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white";

  return (
    <div
      className={`group/vp absolute inset-0 select-none bg-black ${visible ? "" : "cursor-none"}`}
      onPointerMove={(e) => { if (e.pointerType === "mouse") poke(); }}
      onMouseLeave={() => { if (playing) setShow(false); }}
    >
      <video
        ref={v}
        key={src}
        src={src}
        playsInline
        preload="metadata"
        crossOrigin={subtitle ? "anonymous" : undefined}
        data-sub-size={subSize}
        data-sub-bg={subBg}
        className="absolute inset-0 h-full w-full"
      >
        {subtitle && (
          <track ref={trackRef} kind="subtitles" src={subtitle} srcLang="id" label="Indonesia" default />
        )}
      </video>

      {/* elevated anime-style subtitle overlay (automatically lifts above control bar) */}
      {subtitle && subsOn && cues.length > 0 && (
        <div
          className={`pointer-events-none absolute inset-x-4 z-10 flex flex-col items-center gap-1.5 text-center transition-all duration-200 sm:inset-x-8 ${
            visible ? "bottom-20 sm:bottom-24" : "bottom-9 sm:bottom-14"
          }`}
        >
          {cues.map((line, i) => (
            <span
              key={i}
              className={`max-w-[90%] whitespace-pre-line font-bold leading-snug text-white ${
                subSize === "sm"
                  ? "text-sm sm:text-base md:text-lg"
                  : subSize === "lg"
                    ? "text-lg sm:text-2xl md:text-3xl"
                    : "text-base sm:text-xl md:text-2xl"
              } ${
                subBg === "box"
                  ? "rounded-md bg-black/80 px-3 py-1"
                  : "[text-shadow:0_2px_6px_rgba(0,0,0,0.98),0_0_4px_#000,1.5px_1.5px_0_#000,-1.5px_-1.5px_0_#000,1.5px_-1.5px_0_#000,-1.5px_1.5px_0_#000]"
              }`}
            >
              {line}
            </span>
          ))}
        </div>
      )}

      {/* click / tap layer */}
      <div className="absolute inset-0" onPointerUp={onSurface} />

      {/* double-tap ripples */}
      {ripple && (
        <div className={`pointer-events-none absolute inset-y-0 ${ripple === "l" ? "left-0 rounded-r-full" : "right-0 rounded-l-full"} grid w-1/3 place-items-center bg-white/10`}>
          <span className="flex flex-col items-center text-sm font-bold text-white">
            {ripple === "l" ? <RotateCcw size={28} /> : <RotateCw size={28} />}10 detik
          </span>
        </div>
      )}

      {/* loading */}
      {waiting && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-brand-500" />
        </div>
      )}

      {/* big centre play button */}
      {!playing && !waiting && (
        <button
          onClick={toggle}
          aria-label="Putar"
          className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand-500 text-white shadow-[0_0_40px_var(--color-brand-500)] transition hover:scale-110 sm:h-20 sm:w-20"
        >
          <Play size={30} fill="currentColor" className="ml-1" />
        </button>
      )}

      {/* toast */}
      {toast && (
        <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/70 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur">
          {toast}
        </div>
      )}

      {/* top: brand + skip intro */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-3 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}>
        <span className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-white/90">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-brand-500"><Play size={10} fill="#fff" className="ml-px text-white" /></span>
          Rein<span className="text-brand-500">Nime</span>
        </span>
      </div>
      {dur > 0 && time > 5 && time < 240 && (
        <button
          onClick={() => seekBy(INTRO_SKIP)}
          className={`absolute bottom-20 right-3 flex items-center gap-1.5 rounded-full border border-white/30 bg-black/60 px-4 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-brand-500 sm:text-sm ${visible ? "opacity-100" : "opacity-80"}`}
        >
          <FastForward size={15} /> Lewati Intro
        </button>
      )}

      {/* bottom controls */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pb-2 pt-10 transition-opacity duration-300 ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onPointerUp={(e) => e.stopPropagation()}
      >
        {/* seek bar */}
        <div
          ref={bar}
          className="group/bar relative flex h-5 cursor-pointer items-center"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e.clientX); }}
          onPointerMove={(e) => { setHover(posFromEvent(e.clientX)); if (e.buttons) scrub(e.clientX); }}
          onPointerLeave={() => setHover(null)}
        >
          <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover/bar:h-1.5">
            <div className="absolute inset-y-0 left-0 bg-white/40" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 bg-brand-500" style={{ width: `${pct}%` }} />
          </div>
          <span
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-brand-500 shadow transition group-hover/bar:scale-100"
            style={{ left: `${pct}%` }}
          />
          {hover && dur > 0 && (
            <span className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold text-white" style={{ left: hover.x }}>
              {fmt(hover.t)}
            </span>
          )}
        </div>

        <div className="mt-1 flex items-center gap-0.5 sm:gap-1">
          <button onClick={toggle} className={btn} aria-label={playing ? "Jeda" : "Putar"}>
            {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
          <button onClick={() => seekBy(-10)} className={btn} aria-label="Mundur 10 detik"><RotateCcw size={18} /></button>
          <button onClick={() => seekBy(10)} className={btn} aria-label="Maju 10 detik"><RotateCw size={18} /></button>
          <div className="group/vol flex items-center">
            <button onClick={toggleMute} className={btn} aria-label="Suara"><VolIcon size={19} /></button>
            <input
              type="range" min={0} max={1} step={0.05}
              value={muted ? 0 : vol}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="hidden w-0 accent-[var(--color-brand-500)] transition-all group-hover/vol:w-20 sm:block"
            />
          </div>
          <span className="ml-1 whitespace-nowrap text-[11px] font-medium tabular-nums text-white/90 sm:text-xs">
            {fmt(time)} <span className="text-white/50">/ {fmt(dur)}</span>
          </span>

          <div className="relative ml-auto flex items-center gap-0.5">
            {subtitle && (
              <button
                type="button"
                onClick={() => {
                  const next = !subsOn;
                  setSubsOn(next);
                  flash(next ? "Subtitle Aktif" : "Subtitle Mati");
                }}
                className={`${btn} ${subsOn ? "text-brand-500" : "text-white/50"}`}
                aria-label="Subtitle"
                title="Subtitle (CC)"
              >
                <Subtitles size={19} />
              </button>
            )}
            <button
              onClick={() => setMenu(menu ? null : "main")}
              className={`${btn} ${menu ? "rotate-45" : ""}`}
              aria-label="Pengaturan"
            >
              <Settings size={19} />
            </button>
            {menu && (
              <div className="absolute bottom-11 right-0 z-10 w-52 overflow-hidden rounded-xl bg-black/90 py-1 text-sm text-white shadow-2xl backdrop-blur">
                {menu === "main" && (
                  <>
                    <button onClick={() => setMenu("quality")} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10">
                      <span className="flex items-center gap-2"><Settings size={15} /> Kualitas</span>
                      <span className="text-white/60">{quality.current}</span>
                    </button>
                    <button onClick={() => setMenu("speed")} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10">
                      <span className="flex items-center gap-2"><Gauge size={15} /> Kecepatan</span>
                      <span className="text-white/60">{speed === 1 ? "Normal" : `${speed}x`}</span>
                    </button>
                    {subtitle && (
                      <button onClick={() => setMenu("subtitle")} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10">
                        <span className="flex items-center gap-2"><Subtitles size={15} /> Gaya Subtitle</span>
                        <span className="text-white/60">{subSize === "sm" ? "Kecil" : subSize === "lg" ? "Besar" : "Normal"}</span>
                      </button>
                    )}
                  </>
                )}
                {menu === "subtitle" && (
                  <div className="space-y-1 p-2">
                    <p className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-white/50">Ukuran</p>
                    <div className="grid grid-cols-3 gap-1">
                      {([["sm", "Kecil"], ["md", "Normal"], ["lg", "Besar"]] as const).map(([k, lbl]) => (
                        <button
                          key={k}
                          onClick={() => { setSubSize(k); store.set("rn-sub-size", k); }}
                          className={`rounded-lg py-1.5 text-xs font-semibold ${subSize === k ? "bg-brand-500 text-white" : "bg-white/10 text-white/80 hover:bg-white/20"}`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <p className="px-2 pt-2 text-[10px] font-bold uppercase tracking-wider text-white/50">Latar</p>
                    <div className="grid grid-cols-2 gap-1">
                      {([["outline", "Outline"], ["box", "Kotak Gelap"]] as const).map(([k, lbl]) => (
                        <button
                          key={k}
                          onClick={() => { setSubBg(k); store.set("rn-sub-bg", k); }}
                          className={`rounded-lg py-1.5 text-xs font-semibold ${subBg === k ? "bg-brand-500 text-white" : "bg-white/10 text-white/80 hover:bg-white/20"}`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {menu === "quality" && quality.options.map((r) => (
                  <button key={r} onClick={() => { setMenu(null); if (r !== quality.current) quality.onPick(r); }} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10">
                    {r}{r === quality.current && <Check size={15} className="text-brand-500" />}
                  </button>
                ))}
                {menu === "speed" && SPEEDS.map((s) => (
                  <button key={s} onClick={() => setRate(s)} className="flex w-full items-center justify-between px-4 py-2.5 hover:bg-white/10">
                    {s === 1 ? "Normal" : `${s}x`}{s === speed && <Check size={15} className="text-brand-500" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={onFullscreen} className={btn} aria-label="Layar penuh">
            {isFullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
          </button>
        </div>
      </div>
    </div>
  );
}
