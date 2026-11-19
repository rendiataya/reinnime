"use client";
import { Loader2, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useTransition } from "react";

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const [pending, start] = useTransition();
  // keep the box in sync when the URL changes (back/forward, links)
  useEffect(() => setQ(params.get("q") || ""), [params]);
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const v = q.trim();
        if (!v) return;
        (document.activeElement as HTMLElement | null)?.blur?.(); // close the mobile keyboard
        start(() => router.push(`/search?q=${encodeURIComponent(v)}`));
      }}
      className="relative max-w-xl"
      aria-busy={pending}
    >
      {pending ? (
        <Loader2 size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 animate-spin text-brand-500" />
      ) : (
        <Search size={17} className="muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
      )}
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        enterKeyHint="search"
        placeholder="Cari judul anime…"
        className={`surface bordered h-10 w-full rounded-full border pl-10 pr-24 text-sm outline-none transition focus:border-brand-500 ${pending ? "border-brand-500" : ""}`}
      />
      <button
        type="submit"
        disabled={pending}
        className="absolute right-1 top-1/2 h-8 -translate-y-1/2 rounded-full bg-brand-500 px-4 text-xs font-bold text-white transition hover:bg-brand-600 disabled:opacity-80"
      >
        {pending ? "Mencari…" : "Cari"}
      </button>
      {pending && (
        <span className="absolute inset-x-6 -bottom-1 h-0.5 overflow-hidden rounded-full bg-brand-500/20">
          <span className="block h-full w-1/3 animate-[searchbar_1s_ease-in-out_infinite] rounded-full bg-brand-500" />
        </span>
      )}
    </form>
  );
}

export default function SearchBox() {
  return (
    <Suspense fallback={<div className="surface h-10 max-w-xl rounded-full" />}>
      <Inner />
    </Suspense>
  );
}
