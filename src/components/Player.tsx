"use client";
import { AlertTriangle, ChevronDown, RotateCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type Server = { name: string; url: string; resolution: string; alive?: boolean };

const LOAD_TIMEOUT = 12000;
const rank = (r: string) => (r === "Auto" ? 0 : parseInt(r)) || 0;

/**
 * Player that exposes only resolutions (360p/480p/…) to the user.
 * Each resolution may have several providers. If a provider fails (dead per server check,
 * iframe not loading within LOAD_TIMEOUT, or user hits "video error"), we move to the next
 * provider of the same resolution, then down to the next lower resolution.
 */
export default function Player({ servers }: { servers: Server[] }) {
  const byRes = useMemo(() => {
    const m = new Map<string, Server[]>();
    for (const s of servers) {
      if (s.alive === false) continue;
      m.set(s.resolution, [...(m.get(s.resolution) || []), s]);
    }
    return m;
  }, [servers]);

  // highest numeric first; "Auto" (unknown resolution) goes last as the final fallback
  const resolutions = useMemo(
    () => [...byRes.keys()].sort((a, b) => (a === "Auto" ? 1 : b === "Auto" ? -1 : rank(b) - rank(a))),
    [byRes],
  );
  // default: the source site's first (preferred) working server's resolution
  const initialRes = servers.find((s) => s.alive !== false)?.resolution || resolutions[0];

  const [res, setRes] = useState(initialRes);
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const failed = useRef(new Set<string>());

  const current = res ? byRes.get(res)?.[idx] : undefined;

  /** move to next provider; when a resolution runs out, step down to the next lower one */
  const fallback = (reason: string) => {
    if (current) failed.current.add(current.url);
    const order = [...resolutions.slice(resolutions.indexOf(res!)), ...resolutions.slice(0, resolutions.indexOf(res!))];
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
    setNotice("Semua server gagal dimuat. Coba muat ulang halaman nanti.");
  };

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

  if (!resolutions.length || !current)
    return <div className="surface-2 muted grid aspect-video place-items-center rounded-2xl">Video belum tersedia.</div>;

  const pick = (r: string) => {
    failed.current.clear();
    setRes(r);
    setIdx(0);
    setLoaded(false);
    setOpen(false);
  };

  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
        <iframe
          key={current.url}
          src={current.url}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 h-full w-full"
          allowFullScreen
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="no-referrer"
        />
        {!loaded && (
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
            <div className="surface bordered absolute left-0 top-full z-20 mt-2 w-40 overflow-hidden rounded-xl border shadow-xl">
              {resolutions.map((r) => (
                <button
                  key={r}
                  onClick={() => pick(r)}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-brand-500/10 ${r === res ? "font-bold text-brand-500" : ""}`}
                >
                  {r}
                  <span className="muted text-xs">{byRes.get(r)!.length} server</span>
                </button>
              ))}
            </div>
          )}
        </div>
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
