"use client";
import Link from "next/link";
import { History, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  clearSearchHistory,
  readSearchHistory,
  removeSearchHistory,
  subscribeSearchHistory,
} from "./searchHistory";

export default function SearchHistorySection() {
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    setItems(readSearchHistory());
    return subscribeSearchHistory(setItems);
  }, []);

  if (!items.length) return null;

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="muted flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em]">
          <History size={13} /> Riwayat Pencarian
        </h3>
        <button
          type="button"
          onClick={() => setItems(clearSearchHistory())}
          className="muted flex items-center gap-1 text-xs font-semibold transition hover:text-brand-500"
        >
          <Trash2 size={12} /> Hapus semua
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((term) => (
          <div
            key={term}
            className="surface flex items-center overflow-hidden rounded-md text-xs font-semibold transition hover:surface-2"
          >
            <Link
              href={`/search?q=${encodeURIComponent(term)}`}
              className="px-3 py-1.5 transition hover:text-brand-500"
            >
              {term}
            </Link>
            <button
              type="button"
              aria-label={`Hapus ${term}`}
              onClick={() => setItems(removeSearchHistory(term))}
              className="muted pr-2.5 pl-1 py-1.5 transition hover:text-[var(--text)]"
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
