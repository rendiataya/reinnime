"use client";
import { ChevronDown, Download, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DownloadGroup } from "@/lib/scraper";

/** "x265 [Mode Irit Kuota tapi Kualitas Sama Beningnya]" → "x265" */
const shortFormat = (s: string) => s.replace(/\s*[[(][^\])]*[\])]\s*/g, " ").replace(/\s+/g, " ").trim() || s;

/** Height of anything fixed at the bottom of the screen (the mobile bottom nav). */
function bottomObstruction() {
  const nav = document.querySelector<HTMLElement>("nav.fixed.bottom-0");
  if (!nav || getComputedStyle(nav).display === "none") return 0;
  return nav.getBoundingClientRect().height;
}

/** One "Download" button; the dropdown lets the user pick file type → resolution → provider. */
export default function Downloads({ groups, label = "Download" }: { groups: DownloadGroup[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [fi, setFi] = useState(0);
  const [qi, setQi] = useState(0);
  // open below the button, or above it when the bottom nav / screen edge would cover it
  const [up, setUp] = useState(false);
  const [maxH, setMaxH] = useState(420);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const margin = 12;
    const below = window.innerHeight - bottomObstruction() - r.bottom - margin;
    const above = r.top - 64 /* sticky top bar */ - margin;
    const goUp = below < 300 && above > below;
    setUp(goUp);
    setMaxH(Math.max(200, Math.min(460, goUp ? above : below)));
  };

  const toggle = () => {
    if (!open) place();
    setOpen(!open);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    window.addEventListener("resize", place);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("resize", place); };
  }, [open]);

  if (!groups.length) return null;
  const g = groups[Math.min(fi, groups.length - 1)];
  const q = g.qualities[Math.min(qi, g.qualities.length - 1)];
  const tab = (on: boolean) => `rounded-full px-3 py-1 text-xs font-semibold transition ${on ? "bg-brand-500 text-white" : "surface-2 hover:text-brand-500"}`;

  return (
    <div ref={box} className="relative inline-block">
      <button
        ref={btn}
        onClick={toggle}
        className="flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2 text-sm font-bold text-white hover:bg-brand-600"
      >
        <Download size={17} /> {label} <ChevronDown size={16} className={open !== up ? "rotate-180 transition" : "transition"} />
      </button>
      {open && (
        <div
          data-busy
          style={{ maxHeight: maxH }}
          className={`surface bordered absolute left-0 z-30 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border p-4 shadow-2xl ${
            up ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          <p className="muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide">Jenis file</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {groups.map((x, i) => (
              <button key={i} onClick={() => { setFi(i); setQi(0); }} className={tab(i === fi)} title={x.format}>
                {shortFormat(x.format)}
              </button>
            ))}
          </div>
          <p className="muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide">Resolusi</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {g.qualities.map((x, i) => (
              <button key={i} onClick={() => setQi(i)} className={tab(i === qi)}>{x.quality}</button>
            ))}
          </div>
          <p className="muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide">Provider</p>
          <div className="space-y-1">
            {q.links.map((l) => (
              <a
                key={l.url}
                href={l.url}
                target="_blank"
                rel="nofollow noopener noreferrer"
                className="surface-2 flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium hover:bg-brand-500 hover:text-white"
              >
                {l.host.replace(/\s*\(RAR\)/i, "")}
                <span className="flex items-center gap-1 text-xs opacity-70">
                  {/rar/i.test(l.host) && "RAR"} <ExternalLink size={13} />
                </span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
