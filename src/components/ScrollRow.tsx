"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";

/** Horizontal row: swipe on touch, arrow buttons on desktop. */
export default function ScrollRow({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const by = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  const btn = "absolute top-[38%] z-10 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full surface bordered border shadow-lg transition hover:bg-brand-500 hover:text-white md:grid";
  return (
    <div className="relative">
      <button aria-label="Geser kiri" onClick={() => by(-1)} className={`${btn} -left-3`}><ChevronLeft size={18} /></button>
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 md:mx-0 md:px-0">
        {children}
      </div>
      <button aria-label="Geser kanan" onClick={() => by(1)} className={`${btn} -right-3`}><ChevronRight size={18} /></button>
    </div>
  );
}
