"use client";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useTransition } from "react";

function Inner({ large }: { large?: boolean }) {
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
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        enterKeyHint="search"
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
  );
}

export default function SearchBox({ large }: { large?: boolean }) {
  return (
    <Suspense fallback={<div className={`surface-2 w-full rounded-lg ${large ? "h-12" : "h-9.5"}`} />}>
      <Inner large={large} />
    </Suspense>
  );
}
