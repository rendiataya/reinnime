"use client";
import Link from "next/link";
import {
  Activity, Ban, BarChart3, ChevronDown, Clock, Film, Gift, ImageIcon, Megaphone, MessageSquare, Pencil, Plus, Search, Tag as TagIcon, Trash2, Users, VolumeX,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { deleteBannerAction, deleteTagAction, saveBannerAction, saveTagAction } from "@/lib/actions";
import type { Announcement, AutoRule, Banner, Tag, TagStyle } from "@/lib/db";
import { AnnouncementsTab, RewardsTab } from "./DashboardExtra";
import MediaTab from "./MediaTab";
import { untilText } from "@/lib/perms";
import TagChip, { BannerLayer, TAG_ICONS, bannerStyle } from "@/components/TagChip";
import UserBadge, { Avatar } from "@/components/UserBadge";
import UserAdmin from "@/components/UserAdmin";
import { useDialog } from "@/components/Dialog";

type Catalog = { tags: Record<string, Tag>; banners: Record<string, Banner> };
type Row = {
  uid: string; name: string; email: string; image?: string; role: string; level: number; xp: number;
  watchSec: number; comments: number; tags: string[]; tag?: string; banners: string[]; mutedUntil: number;
  blocked: boolean; lastSeen: number; createdAt: number; protected: boolean;
};
type Stats = { users: number; active24h: number; comments: number; watchHours: number; muted: number; blocked: number };

const TABS = [
  { id: "overview", label: "Ringkasan", icon: BarChart3 },
  { id: "media", label: "Video", icon: Film },
  { id: "users", label: "Akun", icon: Users },
  { id: "tags", label: "Tag", icon: TagIcon },
  { id: "banners", label: "Banner", icon: ImageIcon },
  { id: "announce", label: "Pengumuman", icon: Megaphone },
  { id: "rewards", label: "Hadiah Otomatis", icon: Gift },
] as const;

const card = "surface bordered rounded-2xl border p-4 md:p-5";
const input = "surface-2 h-10 w-full rounded-xl px-3 text-sm outline-none focus:ring-2 focus:ring-brand-500";
const label = "muted mb-1 block text-[11px] font-semibold uppercase tracking-wide";

function ago(t: number) {
  if (!t) return "—";
  const s = (Date.now() - t) / 1000;
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} mnt lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

export default function Dashboard({
  selfUid, stats, users, catalog, announcements, rules,
}: {
  selfUid: string; stats: Stats; users: Row[]; catalog: Catalog;
  announcements: Announcement[]; rules: (AutoRule & { granted: number })[];
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("overview");
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Dashboard</h1>
        <span className="rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">Akses DEV</span>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 h-scroll px-4 md:mx-0 md:px-0">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? "bg-brand-500 text-white" : "surface-2"}`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>
      {tab === "overview" && <Overview stats={stats} users={users} catalog={catalog} />}
      {tab === "media" && <MediaTab />}
      {tab === "users" && <UsersTab users={users} catalog={catalog} selfUid={selfUid} />}
      {tab === "tags" && <TagsTab catalog={catalog} />}
      {tab === "banners" && <BannersTab catalog={catalog} />}
      {tab === "announce" && <AnnouncementsTab items={announcements} catalog={catalog} />}
      {tab === "rewards" && <RewardsTab rules={rules} catalog={catalog} />}
    </div>
  );
}

/* ---------------- overview ---------------- */
function Overview({ stats, users, catalog }: { stats: Stats; users: Row[]; catalog: Catalog }) {
  const tiles = [
    { label: "Total akun", value: stats.users, icon: Users },
    { label: "Aktif 24 jam", value: stats.active24h, icon: Activity },
    { label: "Komentar", value: stats.comments, icon: MessageSquare },
    { label: "Jam ditonton", value: stats.watchHours, icon: Clock },
    { label: "Di-mute", value: stats.muted, icon: VolumeX },
    { label: "Diblokir", value: stats.blocked, icon: Ban },
  ];
  const top = [...users].sort((a, b) => b.xp - a.xp).slice(0, 5);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(({ label, value, icon: Icon }) => (
          <div key={label} className={card}>
            <Icon size={18} className="text-brand-500" />
            <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
            <p className="muted text-xs">{label}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className={card}>
          <h2 className="mb-3 font-bold">Level tertinggi</h2>
          <ul className="space-y-2.5">
            {top.map((u, i) => (
              <li key={u.uid} className="flex items-center gap-3">
                <span className="muted w-4 text-sm font-bold">{i + 1}</span>
                <Avatar src={u.image} name={u.name} size={30} />
                <Link href={`/u/${u.uid}`} className="min-w-0 flex-1 text-sm hover:underline">
                  <UserBadge name={u.name} level={u.level} dev={u.role === "dev"} tags={u.tag && catalog.tags[u.tag] ? [catalog.tags[u.tag]] : []} />
                </Link>
                <span className="muted text-xs tabular-nums">{u.xp} XP</span>
              </li>
            ))}
            {!top.length && <li className="muted text-sm">Belum ada akun.</li>}
          </ul>
        </div>
        <div className={card}>
          <h2 className="mb-3 font-bold">Katalog</h2>
          <p className="text-sm"><b>{Object.keys(catalog.tags).length}</b> tag kustom · <b>{Object.keys(catalog.banners).length}</b> banner</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{Object.values(catalog.tags).map((t) => <TagChip key={t.id} tag={t} />)}</div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.values(catalog.banners).map((b) => <span key={b.id} title={b.name} className="h-6 w-16 rounded" style={bannerStyle(b)} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- users ---------------- */
function UsersTab({ users, catalog, selfUid }: { users: Row[]; catalog: Catalog; selfUid: string }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "muted" | "blocked" | "staff">("all");
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter((u) => {
      if (s && !u.name.toLowerCase().includes(s) && !u.email.toLowerCase().includes(s)) return false;
      if (filter === "muted") return u.mutedUntil > Date.now();
      if (filter === "blocked") return u.blocked;
      if (filter === "staff") return u.role !== "user";
      return true;
    });
  }, [users, q, filter]);
  const chip = (on: boolean) => `shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${on ? "bg-brand-500 text-white" : "surface-2"}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau email…" className={`${input} pl-9`} />
        </label>
        <div className="no-scrollbar flex gap-1.5 h-scroll">
          {(["all", "staff", "muted", "blocked"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={chip(filter === f)}>
              {{ all: "Semua", staff: "Staff", muted: "Di-mute", blocked: "Diblokir" }[f]}
            </button>
          ))}
        </div>
      </div>
      <p className="muted text-xs">{list.length} akun</p>
      <ul className="space-y-2">
        {list.map((u) => (
          <li key={u.uid} className="surface bordered overflow-hidden rounded-2xl border">
            <button onClick={() => setOpen(open === u.uid ? null : u.uid)} className="flex w-full items-center gap-3 p-3 text-left">
              <Avatar src={u.image} name={u.name} size={38} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  <UserBadge name={u.name} level={u.level} dev={u.role === "dev"} tags={u.tag && catalog.tags[u.tag] ? [catalog.tags[u.tag]] : []} />
                  {u.role === "admin" && <span className="rounded bg-violet-500 px-1.5 text-[10px] font-bold text-white">ADMIN</span>}
                  {u.blocked && <span className="rounded bg-red-500 px-1.5 text-[10px] font-bold text-white">DIBLOKIR</span>}
                  {u.mutedUntil > Date.now() && <span className="rounded bg-amber-500 px-1.5 text-[10px] font-bold text-white">MUTE {untilText(u.mutedUntil)}</span>}
                </div>
                <p className="muted truncate text-xs">{u.email} · aktif {ago(u.lastSeen)} · {u.comments} komentar</p>
              </div>
              <ChevronDown size={18} className={`muted shrink-0 transition ${open === u.uid ? "rotate-180" : ""}`} />
            </button>
            {open === u.uid && (
              <div className="bordered border-t p-4">
                <UserAdmin user={u} catalog={catalog} selfUid={selfUid} compact />
                <Link href={`/u/${u.uid}`} className="mt-4 inline-block text-xs font-semibold text-brand-500 hover:underline">Buka profil →</Link>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- tags ---------------- */
const STYLES: { id: TagStyle; label: string }[] = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradien bergerak" },
  { id: "shine", label: "Gradien + kilau" },
  { id: "glow", label: "Menyala" },
  { id: "outline", label: "Garis tepi" },
];
const blankTag = (): Tag => ({ id: "", label: "", color: "#ffffff", bg: "#8b5cf6", bg2: "#ec4899", style: "solid", icon: "" });

function TagsTab({ catalog }: { catalog: Catalog }) {
  const router = useRouter();
  const dialog = useDialog();
  const [t, setT] = useState<Tag>(blankTag());
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const set = (p: Partial<Tag>) => setT((x) => ({ ...x, ...p }));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveTagAction(t);
            if (!r.ok) return setMsg(r.error);
            setMsg(t.id ? "Tag diperbarui." : "Tag dibuat."); setT(blankTag()); router.refresh();
          });
        }}
      >
        <h2 className="mb-1 font-bold">{t.id ? `Edit tag${t.system ? " sistem" : ""}` : "Buat tag baru"}</h2>
        <p className="muted mb-4 text-xs">
          {t.system
            ? "Tampilan dan nama tag DEV bisa diubah di sini. Memasang/melepas DEV hanya lewat perintah server: npm run tag."
            : "Tag bisa diberikan ke user lewat tab Akun, profil user, atau hadiah di komentar."}
        </p>
        <div className="space-y-3">
          <label className="block"><span className={label}>Nama / teks tag</span>
            <input value={t.label} maxLength={20} onChange={(e) => set({ label: e.target.value })} placeholder="mis. VIP, Moderator" className={input} />
          </label>
          <label className="block"><span className={label}>Gaya</span>
            <select value={t.style} onChange={(e) => set({ style: e.target.value as TagStyle })} className={input}>
              {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <ColorField label="Teks" value={t.color} onChange={(color) => set({ color })} />
            <ColorField label={t.style === "outline" ? "Garis" : "Latar"} value={t.bg} onChange={(bg) => set({ bg })} />
            {(t.style === "gradient" || t.style === "shine") && <ColorField label="Latar 2" value={t.bg2 || t.bg} onChange={(bg2) => set({ bg2 })} />}
          </div>
          <div>
            <span className={label}>Ikon</span>
            <div className="flex flex-wrap gap-1.5">
              {["", ...Object.keys(TAG_ICONS)].map((k) => {
                const I = TAG_ICONS[k];
                return (
                  <button type="button" key={k || "none"} onClick={() => set({ icon: k })}
                    className={`grid h-8 w-8 place-items-center rounded-lg text-xs ${t.icon === k ? "bg-brand-500 text-white" : "surface-2"}`}>
                    {I ? <I size={15} /> : "—"}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="surface-2 flex items-center gap-2 rounded-xl p-3">
            <span className="muted text-xs">Pratinjau:</span>
            <UserBadge name="Nama User" level={5} tags={t.label ? [{ ...t, id: "preview", system: false }] : []} className="text-sm" />
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          {t.id && <button type="button" onClick={() => setT(blankTag())} className="surface-2 rounded-xl px-4 py-2 text-sm font-semibold">Batal</button>}
          <button disabled={pending || !t.label.trim()} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-500 py-2 text-sm font-bold text-white disabled:opacity-50">
            <Plus size={16} /> {t.id ? "Simpan perubahan" : "Buat tag"}
          </button>
        </div>
        {msg && <p className="mt-2 text-xs text-brand-500">{msg}</p>}
      </form>

      <div className={card}>
        <h2 className="mb-3 font-bold">Semua tag ({Object.keys(catalog.tags).length})</h2>
        <ul className="space-y-2">
          {Object.values(catalog.tags).sort((a, b) => Number(!!b.system) - Number(!!a.system)).map((x) => (
            <li key={x.id} className="surface-2 flex items-center gap-3 rounded-xl p-2.5">
              <TagChip tag={x} />
              <span className="muted flex-1 truncate text-xs">
                {x.system && <span className="mr-1.5 rounded bg-blue-600 px-1.5 py-px text-[10px] font-bold text-white">SISTEM</span>}
                {STYLES.find((s) => s.id === x.style)?.label}
              </span>
              <button onClick={() => setT({ ...blankTag(), ...x })} className="muted hover:text-brand-500" aria-label="Edit"><Pencil size={15} /></button>
              {!x.system && <button
                aria-label="Hapus"
                className="muted hover:text-red-500"
                onClick={async () => {
                  const ok = await dialog.confirm({
                    title: `Hapus tag "${x.label}"?`,
                    message: "Tag ini juga akan dicabut dari semua user yang memilikinya.",
                    confirmText: "Hapus tag",
                    tone: "danger",
                  });
                  if (ok) start(async () => { await deleteTagAction(x.id); router.refresh(); });
                }}
              >
                <Trash2 size={15} />
              </button>}
            </li>
          ))}
          {!Object.keys(catalog.tags).length && <li className="muted text-sm">Belum ada tag.</li>}
        </ul>
      </div>
    </div>
  );
}

/* ---------------- banners ---------------- */
const blankBanner = (): Banner => ({ id: "", name: "", kind: "gradient", colors: ["#3b82f6", "#9333ea"], angle: 135, dim: 0.2 });

/** Center-crop to 4:1 and shrink to 1200×300 JPEG so it stays small in Redis. */
async function toBannerDataUrl(file: File) {
  const bmp = await createImageBitmap(file);
  const W = 1200, H = 300;
  const ratio = W / H;
  let sw = bmp.width, sh = bmp.width / ratio;
  if (sh > bmp.height) { sh = bmp.height; sw = sh * ratio; }
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, W, H);
  for (const q of [0.82, 0.7, 0.58, 0.45]) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 420_000) return url;
  }
  return c.toDataURL("image/jpeg", 0.35);
}

function BannersTab({ catalog }: { catalog: Catalog }) {
  const router = useRouter();
  const dialog = useDialog();
  const [b, setB] = useState<Banner>(blankBanner());
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const set = (p: Partial<Banner>) => setB((x) => ({ ...x, ...p }));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveBannerAction(b);
            if (!r.ok) return setMsg(r.error);
            setMsg(b.id ? "Banner diperbarui." : "Banner dibuat."); setB(blankBanner()); router.refresh();
          });
        }}
      >
        <h2 className="mb-4 font-bold">{b.id ? "Edit banner" : "Buat banner baru"}</h2>
        <div className="space-y-3">
          <label className="block"><span className={label}>Nama banner</span>
            <input value={b.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="mis. Sakura Night" className={input} />
          </label>
          <div className="flex gap-1.5">
            {(["gradient", "image"] as const).map((k) => (
              <button type="button" key={k} onClick={() => set({ kind: k })}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold ${b.kind === k ? "bg-brand-500 text-white" : "surface-2"}`}>
                {k === "gradient" ? "Gradien warna" : "Gambar"}
              </button>
            ))}
          </div>
          {b.kind === "gradient" ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((i) => (
                  <ColorField
                    key={i}
                    label={`Warna ${i + 1}${i === 2 ? " (opsional)" : ""}`}
                    value={b.colors[i] || ""}
                    optional={i === 2}
                    onChange={(c) => { const colors = [...b.colors]; colors[i] = c; set({ colors: colors.filter(Boolean) }); }}
                  />
                ))}
              </div>
              <label className="block"><span className={label}>Arah gradien: {b.angle}°</span>
                <input type="range" min={0} max={360} value={b.angle} onChange={(e) => set({ angle: Number(e.target.value) })} className="w-full accent-[var(--color-brand-500)]" />
              </label>
            </>
          ) : (
            <label className="block"><span className={label}>Upload gambar (dipotong 4:1)</span>
              <input
                type="file" accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try { set({ image: await toBannerDataUrl(f) }); } catch { setMsg("Gambar tidak bisa dibaca."); }
                }}
                className="surface-2 w-full rounded-xl p-2 text-xs"
              />
            </label>
          )}
          <label className="block"><span className={label}>Gelapkan agar teks terbaca: {Math.round(b.dim * 100)}%</span>
            <input type="range" min={0} max={80} value={Math.round(b.dim * 100)} onChange={(e) => set({ dim: Number(e.target.value) / 100 })} className="w-full accent-[var(--color-brand-500)]" />
          </label>
          <div>
            <span className={label}>Pratinjau di komentar</span>
            <div className="relative overflow-hidden rounded-2xl p-4 text-white">
              <BannerLayer banner={b} extraDim={0.25} />
              <div className="relative flex gap-2.5">
                <Avatar name="Nama" size={36} />
                <div className="text-sm">
                  <UserBadge name="Nama User" level={7} />
                  <p className="mt-1">Contoh komentar dengan banner ini ✨</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          {b.id && <button type="button" onClick={() => setB(blankBanner())} className="surface-2 rounded-xl px-4 py-2 text-sm font-semibold">Batal</button>}
          <button disabled={pending || !b.name.trim() || (b.kind === "image" && !b.image)} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-500 py-2 text-sm font-bold text-white disabled:opacity-50">
            <Plus size={16} /> {b.id ? "Simpan perubahan" : "Buat banner"}
          </button>
        </div>
        {msg && <p className="mt-2 text-xs text-brand-500">{msg}</p>}
      </form>

      <div className={card}>
        <h2 className="mb-3 font-bold">Semua banner ({Object.keys(catalog.banners).length})</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {Object.values(catalog.banners).map((x) => (
            <li key={x.id} className="relative h-24 overflow-hidden rounded-xl text-white">
              <BannerLayer banner={x} />
              <div className="relative flex h-full items-end justify-between p-2.5">
                <span className="text-sm font-bold drop-shadow">{x.name}</span>
                <span className="flex gap-1">
                  <button onClick={() => setB({ ...blankBanner(), ...x })} className="grid h-7 w-7 place-items-center rounded-full bg-black/40 hover:bg-black/60" aria-label="Edit"><Pencil size={13} /></button>
                  <button
                    aria-label="Hapus"
                    className="grid h-7 w-7 place-items-center rounded-full bg-black/40 hover:bg-red-500"
                    onClick={async () => {
                      const ok = await dialog.confirm({
                        title: `Hapus banner "${x.name}"?`,
                        message: "Banner ini juga akan dicabut dari semua user yang memilikinya.",
                        confirmText: "Hapus banner",
                        tone: "danger",
                      });
                      if (ok) start(async () => { await deleteBannerAction(x.id); router.refresh(); });
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </div>
            </li>
          ))}
          {!Object.keys(catalog.banners).length && <li className="muted text-sm">Belum ada banner.</li>}
        </ul>
      </div>
    </div>
  );
}

function ColorField({ label: l, value, onChange, optional }: { label: string; value: string; onChange: (v: string) => void; optional?: boolean }) {
  return (
    <label className="block">
      <span className={label}>{l}</span>
      <span className="surface-2 flex h-10 items-center gap-2 rounded-xl px-2">
        <input type="color" value={value || "#000000"} onChange={(e) => onChange(e.target.value)} className="h-7 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
        <span className="truncate text-xs tabular-nums">{value || "—"}</span>
        {optional && value && <button type="button" onClick={() => onChange("")} className="muted ml-auto text-xs">×</button>}
      </span>
    </label>
  );
}
