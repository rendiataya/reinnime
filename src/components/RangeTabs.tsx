"use client";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Horizontally scrollable episode-range chips: swipe on touch, mouse wheel scrolls
 * sideways, arrow buttons appear when there's more to see, and the active chip is
 * scrolled into view on load.
 */
export default function RangeTabs({
  ranges, active, hrefOf,
}: { ranges: { key: string; label: string }[]; active: string; hrefOf: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  const update = () => {
    const el = ref.current;
    if (!el) return;
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.querySelector<HTMLElement>("[data-active]")?.scrollIntoView({ inline: "center", block: "nearest" });
    update();
    // vertical mouse wheel → horizontal scroll (only while there is room to scroll)
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", update);
    return () => { el.removeEventListener("wheel", onWheel); window.removeEventListener("resize", update); };
  }, [active]);

  const by = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: "smooth" });
  const arrow = "surface bordered absolute top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border shadow-md transition hover:bg-brand-500 hover:text-white";

  return (
    <div className="relative mb-3">
      {edge.left && (
        <>
          <span className="pointer-events-none absolute inset-y-0 left-0 z-[5] w-10 bg-gradient-to-r from-[var(--surface)] to-transparent" />
          <button aria-label="Geser kiri" onClick={() => by(-1)} className={`${arrow} -left-1`}><ChevronLeft size={16} /></button>
        </>
      )}
      <div ref={ref} onScroll={update} className="no-scrollbar flex gap-2 overflow-x-auto scroll-smooth px-1 py-0.5">
        {ranges.map((r) => {
          const on = r.key === active;
          return (
            <Link
              key={r.key}
              href={`${hrefOf}${r.key}`}
              scroll={false}
              replace
              data-active={on ? "" : undefined}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${on ? "bg-brand-500 text-white" : "surface-2 hover:text-brand-500"}`}
            >
              {r.label}
            </Link>
          );
        })}
      </div>
      {edge.right && (
        <>
          <span className="pointer-events-none absolute inset-y-0 right-0 z-[5] w-10 bg-gradient-to-l from-[var(--surface)] to-transparent" />
          <button aria-label="Geser kanan" onClick={() => by(1)} className={`${arrow} -right-1`}><ChevronRight size={16} /></button>
        </>
      )}
    </div>
  );
}
