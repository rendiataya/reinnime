"use client";
import { ChevronDown, Download, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DownloadGroup } from "@/lib/scraper";

/** One "Download" button; the dropdown lets the user pick file type → resolution → provider. */
export default function Downloads({ groups, label = "Download" }: { groups: DownloadGroup[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [fi, setFi] = useState(0);
  const [qi, setQi] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!groups.length) return null;
  const g = groups[Math.min(fi, groups.length - 1)];
  const q = g.qualities[Math.min(qi, g.qualities.length - 1)];
  const tab = (on: boolean) => `rounded-full px-3 py-1 text-xs font-semibold transition ${on ? "bg-brand-500 text-white" : "surface-2 hover:text-brand-500"}`;

  return (
    <div ref={box} className="relative inline-block">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2 text-sm font-bold text-white hover:bg-brand-600"
      >
        <Download size={17} /> {label} <ChevronDown size={16} className={open ? "rotate-180 transition" : "transition"} />
      </button>
      {open && (
        <div data-busy className="surface bordered absolute left-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border p-4 shadow-2xl">
          <p className="muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide">Jenis file</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {groups.map((x, i) => (
              <button key={i} onClick={() => { setFi(i); setQi(0); }} className={tab(i === fi)}>{x.format}</button>
            ))}
          </div>
          <p className="muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide">Resolusi</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {g.qualities.map((x, i) => (
              <button key={i} onClick={() => setQi(i)} className={tab(i === qi)}>{x.quality}</button>
            ))}
          </div>
          <p className="muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide">Provider</p>
          <div className="max-h-56 space-y-1 overflow-y-auto">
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
