"use client";
import Link from "next/link";
import { ChevronDown, Gift, Heart, MessageCircle, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { addCommentAction, claimGiftAction, deleteCommentAction, getCommentsAction, toggleCommentLikeAction } from "@/lib/actions";
import type { Banner, Comment, Tag } from "@/lib/db";
import type { PublicMe } from "@/lib/me";
import { untilText } from "@/lib/perms";
import UserBadge, { Avatar } from "./UserBadge";
import TagChip, { BannerLayer, bannerStyle } from "./TagChip";
import ModMenu, { type ModTarget } from "./ModMenu";
import { useDialog } from "./Dialog";

export type Catalog = { tags: Record<string, Tag>; banners: Record<string, Banner> };
type GiftDraft = { kind: "banner" | "tag"; itemId: string; total: number };

function ago(t: number) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "baru saja";
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/* ---------- gift picker (only for accounts with the "gift" permission) ---------- */
function GiftPicker({ catalog, value, onChange }: { catalog: Catalog; value: GiftDraft | null; onChange: (g: GiftDraft | null) => void }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"banner" | "tag">(value?.kind || "banner");
  const [itemId, setItemId] = useState(value?.itemId || "");
  const [total, setTotal] = useState(value?.total || 1);
  const items = kind === "banner" ? Object.values(catalog.banners) : Object.values(catalog.tags).filter((t) => !t.system);
  const tab = (on: boolean) => `flex-1 rounded-lg py-1.5 text-xs font-semibold ${on ? "bg-brand-500 text-white" : "surface-2"}`;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="Kirim hadiah"
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition ${value ? "bg-amber-500 text-white" : "surface-2 hover:text-amber-500"}`}
      >
        <Gift size={17} />
      </button>
      {open && (
        <div data-busy className="surface bordered absolute bottom-full right-0 z-30 mb-2 w-72 rounded-2xl border p-3 shadow-2xl">
          <p className="mb-2 text-sm font-bold">Kirim hadiah</p>
          <div className="mb-2 flex gap-1.5">
            <button type="button" className={tab(kind === "banner")} onClick={() => { setKind("banner"); setItemId(""); }}>Banner</button>
            <button type="button" className={tab(kind === "tag")} onClick={() => { setKind("tag"); setItemId(""); }}>Tag</button>
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto">
            {items.length === 0 && <p className="muted p-2 text-xs">Belum ada {kind}. Buat dulu di Dashboard.</p>}
            {items.map((it) => (
              <button
                type="button"
                key={it.id}
                onClick={() => setItemId(it.id)}
                className={`flex w-full items-center gap-2 rounded-lg p-1.5 text-left text-xs ${itemId === it.id ? "ring-2 ring-brand-500" : "surface-2"}`}
              >
                {"label" in it ? <TagChip tag={it as Tag} /> : (
                  <>
                    <span className="h-6 w-14 shrink-0 rounded" style={bannerStyle(it as Banner)} />
                    <span className="truncate font-medium">{(it as Banner).name}</span>
                  </>
                )}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center justify-between text-xs font-semibold">
            Jumlah
            <input
              type="number" min={1} max={1000} value={total}
              onChange={(e) => setTotal(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
              className="surface-2 h-8 w-20 rounded-lg px-2 text-right outline-none focus:ring-2 focus:ring-brand-500"
            />
          </label>
          <div className="mt-3 flex gap-2">
            {value && (
              <button type="button" className="surface-2 flex-1 rounded-lg py-2 text-xs font-semibold" onClick={() => { onChange(null); setOpen(false); }}>
                Batalkan hadiah
              </button>
            )}
            <button
              type="button"
              disabled={!itemId}
              className="flex-1 rounded-lg bg-brand-500 py-2 text-xs font-bold text-white disabled:opacity-50"
              onClick={() => { onChange({ kind, itemId, total }); setOpen(false); }}
            >
              Lampirkan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Composer({
  me, catalog, placeholder, autoFocus, allowGift, onSubmit, onCancel,
}: {
  me: PublicMe; catalog: Catalog; placeholder: string; autoFocus?: boolean; allowGift?: boolean;
  onSubmit: (t: string, gift: GiftDraft | null) => Promise<string | null>; onCancel?: () => void;
}) {
  const [text, setText] = useState("");
  const [gift, setGift] = useState<GiftDraft | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const giftItem = gift ? (gift.kind === "banner" ? catalog.banners[gift.itemId]?.name : catalog.tags[gift.itemId]?.label) : "";

  if (me.blocked) return <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">Akunmu diblokir dan tidak bisa berkomentar.</p>;
  if (me.mutedUntil > Date.now())
    return <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-600">Kamu sedang di-mute. Bisa berkomentar lagi dalam {untilText(me.mutedUntil)}.</p>;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t && !gift) return;
        start(async () => {
          const error = await onSubmit(t, gift);
          if (error) return setErr(error);
          setErr(""); setText(""); setGift(null);
        });
      }}
    >
      <div className="flex gap-2.5">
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
          {allowGift && <GiftPicker catalog={catalog} value={gift} onChange={setGift} />}
          <button disabled={pending || (!text.trim() && !gift)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500 text-white disabled:opacity-50" aria-label="Kirim">
            <Send size={16} />
          </button>
        </div>
      </div>
      {gift && (
        <p className="ml-12 mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-600">
          <Gift size={13} /> Hadiah: {gift.kind === "banner" ? "Banner" : "Tag"} “{giftItem}” × {gift.total}
          <button type="button" onClick={() => setGift(null)} aria-label="Hapus hadiah"><X size={13} /></button>
        </p>
      )}
      {err && <p className="ml-12 mt-2 text-xs text-red-500">{err}</p>}
    </form>
  );
}

function GiftBox({ c, target, catalog, me, onBanner }: { c: Comment; target: string; catalog: Catalog; me?: PublicMe; onBanner: boolean }) {
  const router = useRouter();
  const [state, setState] = useState({ remaining: c.gift!.remaining, claimed: c.gift!.claimed });
  useEffect(() => setState({ remaining: c.gift!.remaining, claimed: c.gift!.claimed }), [c.gift]);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const g = c.gift!;
  const banner = g.kind === "banner" ? catalog.banners[g.itemId] : undefined;
  const tag = g.kind === "tag" ? catalog.tags[g.itemId] : undefined;
  const own = me?.uid === c.uid;

  return (
    <div className={`mt-2.5 flex items-center gap-3 rounded-xl border p-2.5 ${onBanner ? "border-white/25 bg-black/30" : "border-amber-500/40 bg-amber-500/10"}`}>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-500 text-white"><Gift size={18} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          {banner && <><span className="h-4 w-10 rounded" style={bannerStyle(banner)} /> Banner “{banner.name}”</>}
          {tag && <>Tag <TagChip tag={tag} /></>}
          {!banner && !tag && <span className="opacity-70">Item sudah dihapus</span>}
        </div>
        <p className="mt-0.5 text-[11px] opacity-75">Sisa {state.remaining} dari {g.total}{msg && ` · ${msg}`}</p>
      </div>
      {!own && (banner || tag) && (
        <button
          disabled={pending || state.claimed || state.remaining <= 0}
          onClick={() => {
            if (!me) return router.push("/login");
            start(async () => {
              const r = await claimGiftAction(target, c.id);
              if (r.ok) { setState({ remaining: r.remaining, claimed: true }); setMsg("Berhasil diklaim!"); router.refresh(); }
              else setMsg(r.error);
            });
          }}
          className="shrink-0 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white disabled:bg-gray-400/60"
        >
          {state.claimed ? "Diklaim" : state.remaining <= 0 ? "Habis" : "Klaim"}
        </button>
      )}
    </div>
  );
}

function Item({
  c, me, target, catalog, onReply, onDelete, onMod, small,
}: {
  c: Comment; me?: PublicMe; target: string; catalog: Catalog; small?: boolean;
  onReply: (c: Comment) => void; onDelete: (c: Comment) => void; onMod: (uid: string, patch: Partial<ModTarget>) => void;
}) {
  const router = useRouter();
  const [like, setLike] = useState({ likes: c.likes, liked: c.liked });
  useEffect(() => setLike({ likes: c.likes, liked: c.liked }), [c.likes, c.liked]);
  const [pending, start] = useTransition();
  const banner = c.banner ? catalog.banners[c.banner] : undefined;
  const tags = c.tags.map((id) => catalog.tags[id]).filter(Boolean);
  const canMod = !!me?.perms.includes("moderate");
  const canDelete = me?.uid === c.uid || canMod;
  const act = "flex items-center gap-1 text-xs font-medium transition hover:text-brand-500";

  return (
    <div className={`relative overflow-hidden rounded-2xl ${banner ? "text-white" : "surface-2"} ${small ? "p-3" : "p-3.5 sm:p-4"}`}>
      <BannerLayer banner={banner} extraDim={0.25} />
      <div className="relative flex gap-2.5">
        <Link href={`/u/${c.uid}`} className="shrink-0" aria-label={`Profil ${c.name}`}>
          <Avatar src={c.image} name={c.name} size={small ? 30 : 38} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <Link href={`/u/${c.uid}`} className="min-w-0 hover:underline">
                <UserBadge name={c.name} level={c.level} dev={c.dev} tags={tags} streak={c.streak} />
              </Link>
              <span className={`text-xs ${banner ? "text-white/70" : "muted"}`}>{ago(c.at)}</span>
              {canMod && c.blocked && <span className="rounded bg-red-500 px-1.5 text-[10px] font-bold text-white">DIBLOKIR</span>}
              {canMod && c.mutedUntil > Date.now() && (
                <span className="rounded bg-amber-500 px-1.5 text-[10px] font-bold text-white">MUTE {untilText(c.mutedUntil)}</span>
              )}
            </div>
            <div className="-mr-1 -mt-1">
              <ModMenu
                target={{ uid: c.uid, name: c.name, mutedUntil: c.mutedUntil, blocked: c.blocked }}
                canModerate={canMod}
                isSelf={me?.uid === c.uid}
                onDelete={canDelete ? () => onDelete(c) : undefined}
                onChanged={(patch) => onMod(c.uid, patch)}
              />
            </div>
          </div>
          {(c.text !== "🎁" || !c.gift) && (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">
              {c.replyTo && <span className={`mr-1 font-semibold ${banner ? "text-white" : "text-brand-500"}`}>@{c.replyTo}</span>}
              {c.text}
            </p>
          )}
          {c.gift && <GiftBox c={c} target={target} catalog={catalog} me={me} onBanner={!!banner} />}
          <div className={`mt-2 flex items-center gap-4 ${banner ? "text-white/80" : "muted"}`}>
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
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Comments({
  target, initial, me, catalog,
}: { target: string; initial: Comment[]; me?: PublicMe; catalog: Catalog }) {
  const [list, setList] = useState(initial);
  // live refresh: take the server's latest comments (open threads / drafts are separate state)
  useEffect(() => setList(initial), [initial]);
  // pull the latest comments straight from the server: right after posting, and every
  // 15s while the tab is visible (so other people's comments show up without a reload)
  const pull = async () => {
    const fresh = await getCommentsAction(target).catch(() => null);
    if (fresh) setList(fresh);
  };
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") pull(); }, 15000);
    const onVis = () => { if (document.visibilityState === "visible") pull(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  const [replying, setReplying] = useState<{ threadId: string; to: Comment } | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [, start] = useTransition();
  const total = list.reduce((n, c) => n + 1 + c.replies.length, 0);
  const canGift = !!me?.perms.includes("gift");

  const patchUser = (uid: string, patch: Partial<ModTarget>) => {
    const fix = (c: Comment): Comment => ({ ...(c.uid === uid ? { ...c, ...patch } : c), replies: c.replies.map(fix) });
    setList((l) => l.map(fix));
  };

  const dialog = useDialog();
  const remove = async (c: Comment) => {
    const whose = me && me.uid !== c.uid ? ` milik ${c.name}` : "";
    const ok = await dialog.confirm({
      title: c.parentId ? `Hapus balasan${whose}?` : `Hapus komentar${whose}?`,
      message: c.parentId
        ? "Balasan ini akan dihapus permanen."
        : "Komentar ini beserta semua balasannya akan dihapus permanen.",
      confirmText: "Hapus",
      tone: "danger",
    });
    if (!ok) return;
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
        <div className="mb-6">
          <Composer
            me={me}
            catalog={catalog}
            placeholder="Tulis komentar…"
            allowGift={canGift}
            onSubmit={async (t, gift) => {
              const r = await addCommentAction(target, t, undefined, gift || undefined);
              if (!r.ok) return r.error;
              setList((l) => [r.comment, ...l]);
              pull();
              return null;
            }}
          />
        </div>
      ) : (
        <p className="surface-2 mb-6 rounded-xl p-3 text-sm">
          <Link href="/login" className="font-semibold text-brand-500">Masuk</Link> untuk ikut berkomentar.
        </p>
      )}

      <ul className="space-y-6">
        {list.map((c) => {
          const expanded = open.has(c.id);
          const n = c.replies.length;
          const props = { me, target, catalog, onDelete: remove, onMod: patchUser };
          return (
            <li key={c.id}>
              <Item c={c} {...props} onReply={(to) => { setReplying({ threadId: c.id, to }); setOpen((s) => new Set(s).add(c.id)); }} />
              {n > 0 && (
                <button
                  className="ml-4 mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-brand-500 hover:underline"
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
                <div className="bordered ml-4 mt-3 space-y-3 border-l-2 pl-3 sm:ml-6 sm:pl-4">
                  {(expanded ? c.replies : []).map((r) => (
                    <Item key={r.id} c={r} {...props} small onReply={(to) => setReplying({ threadId: c.id, to })} />
                  ))}
                  {me && replying?.threadId === c.id && (
                    <Composer
                      me={me}
                      catalog={catalog}
                      autoFocus
                      allowGift={canGift}
                      placeholder={`Balas ${replying.to.name}…`}
                      onCancel={() => setReplying(null)}
                      onSubmit={async (t, gift) => {
                        const r = await addCommentAction(target, t, replying.to.id, gift || undefined);
                        if (!r.ok) return r.error;
                        setList((l) => l.map((x) => (x.id === c.id ? { ...x, replies: [...x.replies, r.comment] } : x)));
                        pull();
                        setOpen((s) => new Set(s).add(c.id));
                        setReplying(null);
                        return null;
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
