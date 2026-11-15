"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setActiveBannerAction } from "@/lib/actions";
import type { Banner } from "@/lib/db";
import { bannerStyle } from "@/components/TagChip";

export default function BannerPicker({ owned, active }: { owned: Banner[]; active?: string }) {
  const router = useRouter();
  const [cur, setCur] = useState(active || null);
  useEffect(() => setCur(active || null), [active]);
  const [pending, start] = useTransition();
  const pick = (id: string | null) =>
    start(async () => {
      setCur(id);
      const r = await setActiveBannerAction(id);
      if (r.ok) router.refresh();
    });

  return (
    <div className="surface bordered rounded-2xl border p-5">
      <h2 className="font-bold">Banner</h2>
      <p className="muted mt-0.5 text-xs">Tampil di profil dan sebagai latar komentarmu.</p>
      {owned.length === 0 ? (
        <p className="surface-2 muted mt-3 rounded-xl p-3 text-sm">Kamu belum punya banner. Banner bisa didapat dari hadiah di komentar.</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <button
            disabled={pending}
            onClick={() => pick(null)}
            className={`surface-2 grid h-16 place-items-center rounded-xl text-xs font-semibold ${cur === null ? "ring-2 ring-brand-500" : ""}`}
          >
            Tanpa banner
          </button>
          {owned.map((b) => (
            <button
              key={b.id}
              disabled={pending}
              onClick={() => pick(b.id)}
              style={bannerStyle(b)}
              className={`relative h-16 overflow-hidden rounded-xl text-left ${cur === b.id ? "ring-2 ring-brand-500 ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
            >
              <span className="absolute inset-x-0 bottom-0 bg-black/45 px-2 py-1 text-[11px] font-semibold text-white">{b.name}</span>
              {cur === b.id && <Check size={16} className="absolute right-1.5 top-1.5 rounded-full bg-brand-500 p-0.5 text-white" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
