"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setActiveTagAction } from "@/lib/actions";
import type { Tag } from "@/lib/db";
import TagChip from "@/components/TagChip";
import UserBadge from "@/components/UserBadge";

/** Choose the single tag shown next to your name (from the tags you own). */
export default function TagPicker({
  owned, active, name, level, dev,
}: { owned: Tag[]; active?: string; name: string; level: number; dev: boolean }) {
  const router = useRouter();
  const [cur, setCur] = useState<string | null>(active || null);
  useEffect(() => setCur(active || null), [active]);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const pick = (id: string | null) =>
    start(async () => {
      setCur(id);
      const r = await setActiveTagAction(id);
      if (!r.ok) return setErr(r.error);
      setErr("");
      router.refresh();
    });
  const shown = owned.find((t) => t.id === cur);

  return (
    <div className="surface bordered rounded-2xl border p-5">
      <h2 className="font-bold">Tag</h2>
      <p className="muted mt-0.5 text-xs">Pilih 1 tag yang tampil di samping namamu.</p>
      <div className="surface-2 mt-3 flex items-center gap-2 rounded-xl p-3 text-sm">
        <span className="muted text-xs">Tampil sebagai:</span>
        <UserBadge name={name} level={level} dev={dev} tags={shown ? [shown] : []} />
      </div>
      {owned.length === 0 ? (
        <p className="surface-2 muted mt-3 rounded-xl p-3 text-sm">Kamu belum punya tag. Tag bisa didapat dari event atau hadiah di komentar.</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            disabled={pending}
            onClick={() => pick(null)}
            className={`surface-2 rounded-xl px-3 py-2 text-xs font-semibold ${cur === null ? "ring-2 ring-brand-500" : ""}`}
          >
            Tanpa tag
          </button>
          {owned.map((t) => (
            <button
              key={t.id}
              disabled={pending}
              onClick={() => pick(t.id)}
              className={`surface-2 flex items-center gap-1.5 rounded-xl px-2.5 py-2 ${cur === t.id ? "ring-2 ring-brand-500" : ""}`}
            >
              <TagChip tag={t} />
              {cur === t.id && <Check size={14} className="text-brand-500" />}
            </button>
          ))}
        </div>
      )}
      {err && <p className="mt-2 text-xs text-red-500">{err}</p>}
    </div>
  );
}
