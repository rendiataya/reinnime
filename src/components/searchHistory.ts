"use client";

const KEY = "rn-search-history";
const EVENT = "rn-search-history";
const MAX = 10;

export function readSearchHistory(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, MAX);
  } catch {
    return [];
  }
}

function writeSearchHistory(list: string[]): string[] {
  const next = list.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode / quota */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }
  return next;
}

export function addSearchHistory(term: string): string[] {
  const clean = term.trim();
  if (!clean) return readSearchHistory();
  const prev = readSearchHistory();
  const filtered = prev.filter((x) => x.toLowerCase() !== clean.toLowerCase());
  return writeSearchHistory([clean, ...filtered]);
}

export function removeSearchHistory(term: string): string[] {
  const next = readSearchHistory().filter((x) => x.toLowerCase() !== term.toLowerCase());
  return writeSearchHistory(next);
}

export function clearSearchHistory(): string[] {
  return writeSearchHistory([]);
}

export function subscribeSearchHistory(cb: (items: string[]) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<string[]>).detail;
    cb(Array.isArray(detail) ? detail : readSearchHistory());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb(readSearchHistory());
  };
  window.addEventListener(EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
