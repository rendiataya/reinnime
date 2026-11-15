"use client";
import Link from "next/link";
import { Ban, ChevronRight, Clock, MoreVertical, ShieldCheck, Trash2, User, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { blockUserAction, muteUserAction } from "@/lib/actions";
import { MUTE_OPTIONS, untilText } from "@/lib/perms";
import { useDialog } from "./Dialog";

export type ModTarget = { uid: string; name: string; mutedUntil: number; blocked: boolean };

/** Runs a moderation action and reports the result. Shared by the ⋮ menu and the profile panel. */
export function useModeration(onDone?: (patch: Partial<ModTarget>) => void) {
  const router = useRouter();
  const dialog = useDialog();
  const [pending, start] = useTransition();
  const run = async (
    fn: () => Promise<{ ok: boolean; error?: string }>,
    patch: Partial<ModTarget>,
    ask?: { title: string; message: string; confirmText: string },
  ) => {
    if (ask && !(await dialog.confirm({ ...ask, tone: "danger" }))) return;
    start(async () => {
      const r = await fn();
      if (!r.ok) return void dialog.alert({ title: "Gagal", message: r.error || "Terjadi kesalahan." });
      onDone?.(patch);
      router.refresh();
    });
  };
  return {
    pending,
    mute: (t: ModTarget, min: number) => run(() => muteUserAction(t.uid, min), { mutedUntil: Date.now() + min * 60_000 }),
    unmute: (t: ModTarget) => run(() => muteUserAction(t.uid, 0), { mutedUntil: 0 }),
    block: (t: ModTarget) =>
      run(() => blockUserAction(t.uid, true), { blocked: true }, {
        title: `Blokir ${t.name}?`,
        message: "Akun ini tidak akan bisa masuk, berkomentar, atau berinteraksi sampai blokirnya dibuka.",
        confirmText: "Blokir",
      }),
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
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const mod = useModeration(onChanged);

  // The menu is portaled to <body> with fixed positioning so the comment card's
  // overflow-hidden (needed for rounded banners) can't clip it.
  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const W = 208;
    const up = window.innerHeight - r.bottom < 300 && r.top > 300;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, left: Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8)), up });
  };

  useEffect(() => {
    if (!open) return;
    place();
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) { setOpen(false); setSub(false); }
    };
    const shut = () => { setOpen(false); setSub(false); };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [open]);

  const muted = target.mutedUntil > Date.now();
  const item = "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-brand-500/10 disabled:opacity-50";
  const pick = (fn: () => void) => { fn(); setOpen(false); setSub(false); };

  return (
    <div className="relative">
      <button
        ref={btn}
        onClick={() => setOpen(!open)}
        aria-label="Menu komentar"
        className="grid h-7 w-7 place-items-center rounded-full opacity-70 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
      >
        <MoreVertical size={16} />
      </button>
      {open && pos && createPortal(
        <div
          ref={menu}
          data-busy
          style={{ position: "fixed", top: pos.top, left: pos.left, transform: pos.up ? "translateY(-100%)" : undefined }}
          className="surface bordered z-[60] w-52 overflow-hidden rounded-xl border py-1 text-[var(--text)] shadow-2xl"
        >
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
        </div>,
        document.body,
      )}
    </div>
  );
}
