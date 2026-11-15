"use client";
import Link from "next/link";
import { ChevronDown, Heart, MessageCircle, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addCommentAction, deleteCommentAction, toggleCommentLikeAction } from "@/lib/actions";
import type { Comment } from "@/lib/db";
import UserBadge, { Avatar } from "./UserBadge";

type Me = { uid: string; name: string; image?: string; level: number; dev: boolean };

function ago(t: number) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "baru saja";
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function Composer({
  me, placeholder, autoFocus, onSubmit, onCancel,
}: { me: Me; placeholder: string; autoFocus?: boolean; onSubmit: (t: string) => Promise<void>; onCancel?: () => void }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="flex gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        start(async () => { await onSubmit(t); setText(""); });
      }}
    >
      <Avatar src={me.image} name={me.name} size={onCancel ? 28 : 36} />
      <div className="flex min-w-0 flex-1 gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Escape") onCancel?.(); }}
          maxLength={1000}
          autoFocus={autoFocus}
          placeholder={placeholder}
          className="surface-2 h-10 min-w-0 flex-1 rounded-full px-4 text-sm outline-none focus:ring-2 focus:ring-brand-500"
        />
        <button disabled={pending || !text.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500 text-white disabled:opacity-50" aria-label="Kirim">
          <Send size={16} />
        </button>
      </div>
    </form>
  );
}

function Item({
  c, me, target, onReply, onDelete, small,
}: {
  c: Comment; me?: Me; target: string; small?: boolean;
  onReply: (c: Comment) => void; onDelete: (c: Comment) => void;
}) {
  const router = useRouter();
  const [like, setLike] = useState({ likes: c.likes, liked: c.liked });
  const [pending, start] = useTransition();
  const act = "flex items-center gap-1 text-xs font-medium transition hover:text-brand-500";
  return (
    <div className="flex gap-2.5">
      <Avatar src={c.image} name={c.name} size={small ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <UserBadge name={c.name} level={c.level} dev={c.dev} className="max-w-full" />
          <span className="muted text-xs">{ago(c.at)}</span>
        </div>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">
          {c.replyTo && <span className="mr-1 font-semibold text-brand-500">@{c.replyTo}</span>}
          {c.text}
        </p>
        <div className="muted mt-1.5 flex items-center gap-4">
          <button
            disabled={pending}
            className={`${act} ${like.liked ? "text-brand-500" : ""}`}
            onClick={() => {
              if (!me) return router.push("/login");
              setLike((s) => ({ liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
              start(async () => setLike(await toggleCommentLikeAction(target, c.id)));
            }}
          >
            <Heart size={14} className={like.liked ? "fill-brand-500" : ""} /> {like.likes || ""}
          </button>
          <button className={act} onClick={() => (me ? onReply(c) : router.push("/login"))}>
            <MessageCircle size={14} /> Balas
          </button>
          {(me?.uid === c.uid || me?.dev) && (
            <button className={act} onClick={() => onDelete(c)} aria-label="Hapus" title={me?.uid !== c.uid ? "Hapus sebagai DEV" : undefined}>
              <Trash2 size={14} /> Hapus
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Comments({ target, initial, me }: { target: string; initial: Comment[]; me?: Me }) {
  const [list, setList] = useState(initial);
  const [replying, setReplying] = useState<{ threadId: string; to: Comment } | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [, start] = useTransition();
  const total = list.reduce((n, c) => n + 1 + c.replies.length, 0);

  const remove = (c: Comment) => {
    const whose = me && me.uid !== c.uid ? ` milik ${c.name}` : "";
    if (!confirm(c.parentId ? `Hapus balasan${whose} ini?` : `Hapus komentar${whose} ini beserta balasannya?`)) return;
    start(async () => {
      if (!(await deleteCommentAction(target, c.id))) return;
      setList((l) =>
        c.parentId
          ? l.map((t) => (t.id === c.parentId ? { ...t, replies: t.replies.filter((r) => r.id !== c.id) } : t))
          : l.filter((t) => t.id !== c.id),
      );
    });
  };

  return (
    <section className="surface bordered rounded-2xl border p-4 md:p-5">
      <h2 className="mb-4 text-lg font-bold">Komentar ({total})</h2>
      {me ? (
        <div className="mb-5">
          <Composer
            me={me}
            placeholder="Tulis komentar…"
            onSubmit={async (t) => {
              const c = await addCommentAction(target, t);
              setList((l) => [c, ...l]);
            }}
          />
        </div>
      ) : (
        <p className="surface-2 mb-5 rounded-xl p-3 text-sm">
          <Link href="/login" className="font-semibold text-brand-500">Masuk</Link> untuk ikut berkomentar.
        </p>
      )}

      <ul className="space-y-5">
        {list.map((c) => {
          const expanded = open.has(c.id);
          const n = c.replies.length;
          return (
            <li key={c.id}>
              <Item c={c} me={me} target={target} onReply={(to) => { setReplying({ threadId: c.id, to }); setOpen((s) => new Set(s).add(c.id)); }} onDelete={remove} />
              {n > 0 && (
                <button
                  className="ml-[46px] mt-2 flex items-center gap-1.5 text-xs font-semibold text-brand-500 hover:underline"
                  onClick={() => setOpen((s) => {
                    const next = new Set(s);
                    if (next.has(c.id)) { next.delete(c.id); if (replying?.threadId === c.id) setReplying(null); }
                    else next.add(c.id);
                    return next;
                  })}
                >
                  <ChevronDown size={14} className={`transition ${expanded ? "rotate-180" : ""}`} />
                  {expanded ? "Sembunyikan balasan" : `Lihat ${n} balasan`}
                </button>
              )}
              {((expanded && n > 0) || replying?.threadId === c.id) && (
                <div className="bordered ml-[18px] mt-3 space-y-3 border-l-2 pl-4">
                  {(expanded ? c.replies : []).map((r) => (
                    <Item key={r.id} c={r} me={me} target={target} small onReply={(to) => setReplying({ threadId: c.id, to })} onDelete={remove} />
                  ))}
                  {me && replying?.threadId === c.id && (
                    <Composer
                      me={me}
                      autoFocus
                      placeholder={`Balas ${replying.to.name}…`}
                      onCancel={() => setReplying(null)}
                      onSubmit={async (t) => {
                        const r = await addCommentAction(target, t, replying.to.id);
                        setList((l) => l.map((x) => (x.id === c.id ? { ...x, replies: [...x.replies, r] } : x)));
                        setOpen((s) => new Set(s).add(c.id));
                        setReplying(null);
                      }}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
        {!list.length && <li className="muted text-sm">Belum ada komentar. Jadilah yang pertama!</li>}
      </ul>
    </section>
  );
}
