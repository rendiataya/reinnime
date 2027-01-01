"use client";
import { ArrowRight, History, Loader2, Search, Trash2, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";
import {
  addSearchHistory,
  clearSearchHistory,
  readSearchHistory,
  removeSearchHistory,
  subscribeSearchHistory,
} from "./searchHistory";

function Inner({ large }: { large?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const urlQ = params.get("q") || "";
  const [q, setQ] = useState(urlQ);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync input with URL & record URL searches into history
  useEffect(() => {
    setQ(urlQ);
    if (urlQ.trim()) setHistory(addSearchHistory(urlQ));
  }, [urlQ]);

  // Load & subscribe to search history changes across components/tabs
  useEffect(() => {
    setHistory(readSearchHistory());
    return subscribeSearchHistory(setHistory);
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  const submit = (raw: string) => {
    const v = raw.trim();
    if (!v) return;
    setQ(v);
    setHistory(addSearchHistory(v));
    setOpen(false);
    inputRef.current?.blur();
    start(() => router.push(`/search?q=${encodeURIComponent(v)}`));
  };

  const trimmed = q.trim().toLowerCase();
  const filtered = trimmed
    ? history.filter((item) => item.toLowerCase().includes(trimmed))
    : history;

  return (
    <div ref={wrapRef} className="relative w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
        className="relative w-full"
        aria-busy={pending}
      >
        {pending ? (
          <Loader2
            size={large ? 18 : 16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 animate-spin text-brand-500"
          />
        ) : (
          <Search
            size={large ? 18 : 16}
            className="muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
          />
        )}
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={large ? "Cari anime, episode, atau genre…" : "Cari anime, episode, genre…"}
          className={`surface-2 w-full rounded-lg pl-10 pr-12 outline-none transition placeholder:text-[var(--muted)] focus:ring-1 focus:ring-brand-500 ${
            large ? "h-12 text-[15px]" : "h-9.5 text-sm"
          } ${pending ? "ring-1 ring-brand-500" : ""}`}
        />
        <button
          type="submit"
          disabled={pending}
          aria-label="Cari"
          className={`surface-3 absolute right-1.5 top-1/2 grid -translate-y-1/2 place-items-center rounded-md text-[var(--text)] transition hover:bg-brand-500 hover:text-white disabled:opacity-70 ${
            large ? "h-9 w-9" : "h-7 w-7"
          }`}
        >
          <ArrowRight size={large ? 17 : 15} />
        </button>
        {pending && (
          <span className="absolute inset-x-2 -bottom-1 h-0.5 overflow-hidden rounded-full bg-brand-500/20">
            <span className="block h-full w-1/3 animate-[searchbar_1s_ease-in-out_infinite] rounded-full bg-brand-500" />
          </span>
        )}
      </form>

      {/* Search History Dropdown */}
      {open && filtered.length > 0 && (
        <div className="surface absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-lg p-1.5 shadow-2xl ring-1 ring-[var(--border)]">
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="muted text-[10px] font-bold uppercase tracking-[0.12em]">
              Riwayat Pencarian
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setHistory(clearSearchHistory())}
              className="muted flex items-center gap-1 text-[11px] font-semibold transition hover:text-brand-500"
            >
              <Trash2 size={11} /> Hapus semua
            </button>
          </div>
          <ul className="max-h-64 overflow-y-auto">
            {filtered.map((item) => (
              <li key={item} className="group flex items-center rounded-md transition hover:surface-2">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => submit(item)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-sm"
                >
                  <History size={14} className="muted shrink-0" />
                  <span className="truncate font-medium">{item}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Hapus ${item}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setHistory(removeSearchHistory(item))}
                  className="muted mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-md opacity-70 transition hover:surface-3 hover:text-[var(--text)] hover:opacity-100"
                >
                  <X size={13} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function SearchBox({ large }: { large?: boolean }) {
  return (
    <Suspense fallback={<div className={`surface-2 w-full rounded-lg ${large ? "h-12" : "h-9.5"}`} />}>
      <Inner large={large} />
    </Suspense>
  );
}
