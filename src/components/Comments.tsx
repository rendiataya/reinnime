"use client";
import Link from "next/link";
import { Send, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { addCommentAction, deleteCommentAction } from "@/lib/actions";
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

export default function Comments({ target, initial, me }: { target: string; initial: Comment[]; me?: Me }) {
  const [list, setList] = useState(initial);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();

  return (
    <section className="surface bordered rounded-2xl border p-4 md:p-5">
      <h2 className="mb-4 text-lg font-bold">Komentar ({list.length})</h2>
      {me ? (
        <form
          className="mb-5 flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t) return;
            start(async () => {
              const c = await addCommentAction(target, t);
              setList((l) => [c, ...l]);
              setText("");
            });
          }}
        >
          <Avatar src={me.image} name={me.name} />
          <div className="flex flex-1 gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1000}
              placeholder="Tulis komentar… (+10 XP)"
              className="surface-2 h-10 min-w-0 flex-1 rounded-full px-4 text-sm outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button disabled={pending || !text.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500 text-white disabled:opacity-50" aria-label="Kirim">
              <Send size={16} />
            </button>
          </div>
        </form>
      ) : (
        <p className="surface-2 mb-5 rounded-xl p-3 text-sm">
          <Link href="/login" className="font-semibold text-brand-500">Masuk</Link> untuk ikut berkomentar.
        </p>
      )}
      <ul className="space-y-4">
        {list.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar src={c.image} name={c.name} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                <UserBadge name={c.name} level={c.level} dev={c.dev} className="max-w-full" />
                <span className="muted text-xs">{ago(c.at)}</span>
                {me?.uid === c.uid && (
                  <button
                    className="muted ml-auto hover:text-brand-500"
                    aria-label="Hapus"
                    onClick={() => start(async () => {
                      if (await deleteCommentAction(target, c.id)) setList((l) => l.filter((x) => x.id !== c.id));
                    })}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{c.text}</p>
            </div>
          </li>
        ))}
        {!list.length && <li className="muted text-sm">Belum ada komentar. Jadilah yang pertama!</li>}
      </ul>
    </section>
  );
}
