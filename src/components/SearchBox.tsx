"use client";
import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
      className="relative max-w-xl"
    >
      <Search size={17} className="muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        placeholder="Cari judul anime…"
        className="surface bordered h-10 w-full rounded-full border pl-10 pr-4 text-sm outline-none transition focus:border-brand-500"
      />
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
