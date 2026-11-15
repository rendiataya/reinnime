"use client";
import Link from "next/link";
import { Ban, ChevronRight, Clock, MoreVertical, ShieldCheck, Trash2, User, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { blockUserAction, muteUserAction } from "@/lib/actions";
import { MUTE_OPTIONS, untilText } from "@/lib/perms";

export type ModTarget = { uid: string; name: string; mutedUntil: number; blocked: boolean };

/** Runs a moderation action and reports the result. Shared by the ⋮ menu and the profile panel. */
export function useModeration(onDone?: (patch: Partial<ModTarget>) => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, patch: Partial<ModTarget>, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    start(async () => {
      const r = await fn();
      if (!r.ok) return alert(r.error || "Gagal.");
      onDone?.(patch);
      router.refresh();
    });
  };
  return {
    pending,
    mute: (t: ModTarget, min: number) => run(() => muteUserAction(t.uid, min), { mutedUntil: Date.now() + min * 60_000 }),
    unmute: (t: ModTarget) => run(() => muteUserAction(t.uid, 0), { mutedUntil: 0 }),
    block: (t: ModTarget) => run(() => blockUserAction(t.uid, true), { blocked: true }, `Blokir ${t.name}? Akun ini tidak akan bisa masuk dan berinteraksi.`),
    unblock: (t: ModTarget) => run(() => blockUserAction(t.uid, false), { blocked: false }),
  };
}

/** The "⋮" menu on comments for moderators. */
export default function ModMenu({
  target, canModerate, isSelf, onDelete, onChanged,
}: {
  target: ModTarget;
  canModerate: boolean;
  isSelf: boolean;
  onDelete?: () => void;
  onChanged?: (patch: Partial<ModTarget>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const mod = useModeration(onChanged);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setOpen(false); setSub(false); } };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const muted = target.mutedUntil > Date.now();
  const item = "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-brand-500/10 disabled:opacity-50";
  const pick = (fn: () => void) => { fn(); setOpen(false); setSub(false); };

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-label="Menu komentar"
        className="grid h-7 w-7 place-items-center rounded-full opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
      >
        <MoreVertical size={16} />
      </button>
      {open && (
        <div className="surface bordered absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-xl border py-1 text-[var(--text)] shadow-2xl">
          <Link href={`/u/${target.uid}`} className={item}><User size={15} /> Lihat profil</Link>
          {onDelete && (
            <button className={item} onClick={() => pick(onDelete)}><Trash2 size={15} /> Hapus komentar</button>
          )}
          {canModerate && !isSelf && (
            <>
              <div className="bordered my-1 border-t" />
              {muted ? (
                <button className={item} disabled={mod.pending} onClick={() => pick(() => mod.unmute(target))}>
                  <Volume2 size={15} /> Unmute <span className="muted ml-auto text-[11px]">{untilText(target.mutedUntil)}</span>
                </button>
              ) : (
                <button className={item} onClick={() => setSub(!sub)}>
                  <Clock size={15} /> Mute… <ChevronRight size={14} className={`ml-auto transition ${sub ? "rotate-90" : ""}`} />
                </button>
              )}
              {sub && !muted && (
                <div className="surface-2 max-h-48 overflow-y-auto py-1">
                  {MUTE_OPTIONS.map((o) => (
                    <button key={o.min} className={`${item} pl-9`} disabled={mod.pending} onClick={() => pick(() => mod.mute(target, o.min))}>
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
              {target.blocked ? (
                <button className={item} disabled={mod.pending} onClick={() => pick(() => mod.unblock(target))}>
                  <ShieldCheck size={15} /> Buka blokir
                </button>
              ) : (
                <button className={`${item} text-red-500`} disabled={mod.pending} onClick={() => pick(() => mod.block(target))}>
                  <Ban size={15} /> Blokir akun
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
