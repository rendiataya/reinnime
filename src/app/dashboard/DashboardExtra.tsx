"use client";
import { CalendarClock, Gift, History, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  applyRuleToPastAction, deleteAnnouncementAction, deleteRuleAction, saveAnnouncementAction, saveRuleAction,
} from "@/lib/actions";
import type { Announcement, AnnTone, AutoRule, Banner, Tag } from "@/lib/db";
import { AnnouncementCard, TONE_STYLE } from "@/components/AnnouncementBar";
import TagChip, { bannerStyle } from "@/components/TagChip";
import { useDialog } from "@/components/Dialog";

type Catalog = { tags: Record<string, Tag>; banners: Record<string, Banner> };
const card = "surface bordered rounded-2xl border p-4 md:p-5";
const input = "surface-2 h-10 w-full rounded-xl px-3 text-sm outline-none focus:ring-2 focus:ring-brand-500";
const label = "muted mb-1 block text-[11px] font-semibold uppercase tracking-wide";

/* datetime-local <-> epoch ms (in the viewer's local time zone) */
const toInput = (ms: number) => {
  if (!ms) return "";
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromInput = (s: string) => (s ? new Date(s).getTime() : 0);
const fmt = (ms: number) =>
  ms ? new Date(ms).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function status(enabled: boolean, start: number, end: number) {
  const now = Date.now();
  if (!enabled) return { text: "Nonaktif", cls: "bg-gray-500" };
  if (start && now < start) return { text: "Terjadwal", cls: "bg-amber-500" };
  if (end && now > end) return { text: "Selesai", cls: "bg-gray-500" };
  return { text: "Aktif", cls: "bg-emerald-500" };
}

function Toggle({ on, onChange, text }: { on: boolean; onChange: (v: boolean) => void; text: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
      {text}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-brand-500" : "surface-2 ring-1 ring-inset ring-black/10"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

function TimeRange({ start, end, onChange, startHint }: { start: number; end: number; onChange: (s: number, e: number) => void; startHint: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block"><span className={label}>Mulai</span>
        <input type="datetime-local" value={toInput(start)} onChange={(e) => onChange(fromInput(e.target.value), end)} className={input} />
        <span className="muted mt-0.5 block text-[11px]">{startHint}</span>
      </label>
      <label className="block"><span className={label}>Selesai</span>
        <input type="datetime-local" value={toInput(end)} onChange={(e) => onChange(start, fromInput(e.target.value))} className={input} />
        <span className="muted mt-0.5 block text-[11px]">Kosongkan = tidak berakhir</span>
      </label>
    </div>
  );
}

/* ====================== Announcements ====================== */

const blankAnn = (): Announcement => ({
  id: "", title: "", body: "", imageOnly: false, tone: "promo", startAt: 0, endAt: 0,
  enabled: true, dismissible: true, createdAt: 0,
});

/** Keep GIFs as-is (animation), otherwise shrink to max 1600px wide JPEG. */
async function toAnnImage(file: File): Promise<string> {
  if (file.type === "image/gif") {
    if (file.size > 440_000) throw new Error("GIF maksimal ±430 KB.");
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
  }
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.82, 0.7, 0.58, 0.45, 0.35]) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 580_000) return url;
  }
  throw new Error("Gambar terlalu besar.");
}

/** Optional gift attached to an announcement (tag or banner, limited or unlimited). */
function AnnGiftField({ value, onChange, catalog }: { value?: Announcement["gift"]; onChange: (g: Announcement["gift"]) => void; catalog: Catalog }) {
  const on = !!value;
  const kind = value?.kind || "banner";
  const tags = Object.values(catalog.tags).filter((t) => !t.system);
  const banners = Object.values(catalog.banners);
  const set = (p: Partial<NonNullable<Announcement["gift"]>>) =>
    onChange({ kind, itemId: "", total: 0, rev: 0, ...(value || {}), ...p });
  return (
    <div className="surface-2 space-y-3 rounded-xl p-3">
      <Toggle on={on} onChange={(v) => onChange(v ? { kind: "banner", itemId: "", total: 0, rev: 0 } : undefined)} text="🎁 Lampirkan hadiah (bisa diklaim pengunjung)" />
      {on && (
        <>
          <div className="flex gap-1.5">
            {(["banner", "tag"] as const).map((k) => (
              <button type="button" key={k} onClick={() => set({ kind: k, itemId: "" })}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${kind === k ? "bg-brand-500 text-white" : "surface"}`}>
                {k === "banner" ? "Banner" : "Tag"}
              </button>
            ))}
          </div>
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {kind === "tag" && tags.map((t) => (
              <button type="button" key={t.id} onClick={() => set({ itemId: t.id })}
                className={`rounded-lg p-1.5 ${value?.itemId === t.id ? "ring-2 ring-brand-500" : "surface"}`}><TagChip tag={t} /></button>
            ))}
            {kind === "banner" && banners.map((b) => (
              <button type="button" key={b.id} onClick={() => set({ itemId: b.id })}
                className={`flex items-center gap-1.5 rounded-lg p-1.5 pr-2 text-xs ${value?.itemId === b.id ? "ring-2 ring-brand-500" : "surface"}`}>
                <span className="h-5 w-12 rounded" style={bannerStyle(b)} /> {b.name}
              </button>
            ))}
            {(kind === "tag" ? tags : banners).length === 0 && <span className="muted text-xs">Belum ada {kind}. Buat dulu di tab {kind === "tag" ? "Tag" : "Banner"}.</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold">Jumlah:</span>
            <button type="button" onClick={() => set({ total: 0 })} className={`rounded-lg px-3 py-1.5 font-semibold ${value?.total === 0 ? "bg-brand-500 text-white" : "surface"}`}>Tak terbatas</button>
            <input
              type="number" min={1} max={100000} placeholder="mis. 100"
              value={value?.total ? value.total : ""}
              onChange={(e) => set({ total: Math.max(0, Math.min(100000, Number(e.target.value) || 0)) })}
              className="surface h-8 w-28 rounded-lg px-2 outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <p className="muted text-[11px]">1 akun hanya bisa klaim 1×. Mengganti item atau jumlah akan mereset stok & daftar klaim.</p>
        </>
      )}
    </div>
  );
}

export function AnnouncementsTab({ items, catalog }: { items: Announcement[]; catalog: Catalog }) {
  const router = useRouter();
  const dialog = useDialog();
  const [a, setA] = useState<Announcement>(blankAnn());
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<Announcement>) => setA((x) => ({ ...x, ...p }));

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveAnnouncementAction(a);
            if (!r.ok) return setMsg({ ok: false, t: r.error });
            setMsg({ ok: true, t: a.id ? "Pengumuman diperbarui." : "Pengumuman dibuat." });
            setA(blankAnn()); router.refresh();
          });
        }}
      >
        <h2 className="mb-1 font-bold">{a.id ? "Edit pengumuman" : "Buat pengumuman"}</h2>
        <p className="muted mb-4 text-xs">Tampil di paling atas halaman Home selama periode aktif.</p>
        <div className="space-y-3">
          <label className="block"><span className={label}>Judul</span>
            <input value={a.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="mis. Event Halloween dimulai! 🎃" className={input} />
          </label>
          <label className="block"><span className={label}>Teks</span>
            <textarea value={a.body} maxLength={600} rows={3} onChange={(e) => set({ body: e.target.value })} placeholder="Detail pengumuman…" className={`${input} h-auto py-2`} />
          </label>
          <div>
            <span className={label}>Gambar (opsional, JPG/PNG/WebP/GIF)</span>
            <div className="flex items-center gap-2">
              <input
                type="file" accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={async (e) => {
                  const f = e.target.files?.[0]; e.target.value = "";
                  if (!f) return;
                  try { set({ image: await toAnnImage(f) }); } catch (err) { setMsg({ ok: false, t: (err as Error).message }); }
                }}
                className="surface-2 min-w-0 flex-1 rounded-xl p-2 text-xs"
              />
              {a.image && <button type="button" onClick={() => set({ image: undefined, imageOnly: false })} className="surface-2 rounded-xl px-3 py-2 text-xs font-semibold">Hapus</button>}
            </div>
            {a.image && (
              <div className="mt-2"><Toggle on={a.imageOnly} onChange={(v) => set({ imageOnly: v })} text="Tampilkan gambar saja (banner penuh, teks disembunyikan)" /></div>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr]">
            <label className="block"><span className={label}>Link tombol (opsional)</span>
              <input value={a.linkUrl || ""} onChange={(e) => set({ linkUrl: e.target.value })} placeholder="/anime/one-piece atau https://…" className={input} />
            </label>
            <label className="block"><span className={label}>Teks tombol</span>
              <input value={a.linkText || ""} maxLength={30} onChange={(e) => set({ linkText: e.target.value })} placeholder="Lihat" className={input} />
            </label>
          </div>
          <div>
            <span className={label}>Warna</span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(TONE_STYLE) as AnnTone[]).map((t) => (
                <button type="button" key={t} onClick={() => set({ tone: t })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${TONE_STYLE[t].box} ${a.tone === t ? "ring-2 ring-offset-2 ring-brand-500 ring-offset-[var(--surface)]" : "opacity-80"}`}>
                  {TONE_STYLE[t].label}
                </button>
              ))}
            </div>
          </div>
          <AnnGiftField value={a.gift} onChange={(gift) => set({ gift })} catalog={catalog} />
          <TimeRange start={a.startAt} end={a.endAt} onChange={(s, e) => set({ startAt: s, endAt: e })} startHint="Kosongkan = langsung tampil" />
          <div className="surface-2 space-y-2.5 rounded-xl p-3">
            <Toggle on={a.enabled} onChange={(v) => set({ enabled: v })} text="Aktif" />
            <Toggle on={a.dismissible} onChange={(v) => set({ dismissible: v })} text="Bisa ditutup oleh pengunjung" />
          </div>
          <div>
            <span className={label}>Pratinjau</span>
            {a.title || a.body || a.image
              ? <AnnouncementCard a={a.gift && !a.gift.itemId ? { ...a, gift: undefined } : a} onClose={() => {}} catalog={catalog} preview />
              : <p className="muted text-xs">Isi judul, teks, atau gambar untuk melihat pratinjau.</p>}
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          {a.id && <button type="button" onClick={() => setA(blankAnn())} className="surface-2 rounded-xl px-4 py-2 text-sm font-semibold">Batal</button>}
          <button disabled={pending} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-500 py-2 text-sm font-bold text-white disabled:opacity-50">
            <Plus size={16} /> {a.id ? "Simpan perubahan" : "Publikasikan"}
          </button>
        </div>
        {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-emerald-500" : "text-red-500"}`}>{msg.t}</p>}
      </form>

      <div className={card}>
        <h2 className="mb-3 font-bold">Semua pengumuman ({items.length})</h2>
        <ul className="space-y-2.5">
          {items.map((x) => {
            const s = status(x.enabled, x.startAt, x.endAt);
            return (
              <li key={x.id} className="surface-2 rounded-xl p-3">
                <div className="flex items-start gap-3">
                  {x.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={x.image} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" />
                    : <span className={`h-12 w-20 shrink-0 rounded-lg ${TONE_STYLE[x.tone].box}`} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`rounded px-1.5 py-px text-[10px] font-bold text-white ${s.cls}`}>{s.text}</span>
                      <p className="truncate text-sm font-semibold">{x.gift && "🎁 "}{x.title || x.body || "(gambar)"}</p>
                    </div>
                    <p className="muted mt-1 flex items-center gap-1 text-[11px]"><CalendarClock size={12} /> {x.startAt ? fmt(x.startAt) : "Langsung"} → {x.endAt ? fmt(x.endAt) : "tanpa batas"}</p>
                  </div>
                  <button onClick={() => { setA({ ...blankAnn(), ...x }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="muted hover:text-brand-500" aria-label="Edit"><Pencil size={15} /></button>
                  <button
                    aria-label="Hapus"
                    className="muted hover:text-red-500"
                    onClick={async () => {
                      if (await dialog.confirm({ title: "Hapus pengumuman?", message: x.title || "Pengumuman ini akan dihapus permanen.", confirmText: "Hapus", tone: "danger" }))
                        start(async () => { await deleteAnnouncementAction(x.id); router.refresh(); });
                    }}
                  ><Trash2 size={15} /></button>
                </div>
              </li>
            );
          })}
          {!items.length && <li className="muted text-sm">Belum ada pengumuman.</li>}
        </ul>
      </div>
    </div>
  );
}

/* ====================== Auto rewards ====================== */

const blankRule = (): AutoRule => ({ id: "", name: "", kind: "tag", itemId: "", startAt: Date.now(), endAt: 0, enabled: true, createdAt: 0 });

export function RewardsTab({ rules, catalog }: { rules: (AutoRule & { granted: number })[]; catalog: Catalog }) {
  const router = useRouter();
  const dialog = useDialog();
  const [r, setR] = useState<AutoRule>(blankRule());
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<AutoRule>) => setR((x) => ({ ...x, ...p }));
  const tags = Object.values(catalog.tags).filter((t) => !t.system);
  const banners = Object.values(catalog.banners);
  const itemName = (x: AutoRule) => (x.kind === "tag" ? catalog.tags[x.itemId]?.label : catalog.banners[x.itemId]?.name) || "(item dihapus)";

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await saveRuleAction(r);
            if (!res.ok) return setMsg({ ok: false, t: res.error });
            setMsg({ ok: true, t: r.id ? "Aturan diperbarui." : "Aturan dibuat. Akun yang login di periode ini akan otomatis mendapatkannya." });
            setR(blankRule()); router.refresh();
          });
        }}
      >
        <h2 className="mb-1 font-bold">{r.id ? "Edit aturan" : "Hadiah otomatis baru"}</h2>
        <p className="muted mb-4 text-xs">Setiap akun yang login/berkunjung selama periode ini otomatis mendapat item (1× per akun).</p>
        <div className="space-y-3">
          <label className="block"><span className={label}>Nama aturan</span>
            <input value={r.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder="mis. Early Supporter Desember" className={input} />
          </label>
          <div className="flex gap-1.5">
            {(["tag", "banner"] as const).map((k) => (
              <button type="button" key={k} onClick={() => set({ kind: k, itemId: "" })}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold ${r.kind === k ? "bg-brand-500 text-white" : "surface-2"}`}>
                {k === "tag" ? "Tag" : "Banner"}
              </button>
            ))}
          </div>
          <div>
            <span className={label}>Pilih {r.kind}</span>
            <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
              {r.kind === "tag" && tags.map((t) => (
                <button type="button" key={t.id} onClick={() => set({ itemId: t.id })}
                  className={`rounded-lg p-1.5 ${r.itemId === t.id ? "ring-2 ring-brand-500" : "surface-2"}`}><TagChip tag={t} /></button>
              ))}
              {r.kind === "banner" && banners.map((b) => (
                <button type="button" key={b.id} onClick={() => set({ itemId: b.id })}
                  className={`flex items-center gap-1.5 rounded-lg p-1.5 pr-2 text-xs ${r.itemId === b.id ? "ring-2 ring-brand-500" : "surface-2"}`}>
                  <span className="h-5 w-12 rounded" style={bannerStyle(b)} /> {b.name}
                </button>
              ))}
              {(r.kind === "tag" ? tags : banners).length === 0 && <span className="muted text-xs">Belum ada {r.kind}. Buat dulu di tab {r.kind === "tag" ? "Tag" : "Banner"}.</span>}
            </div>
          </div>
          <TimeRange start={r.startAt} end={r.endAt} onChange={(s, e) => set({ startAt: s, endAt: e })} startHint="Login sejak waktu ini mendapat hadiah" />
          <div className="surface-2 rounded-xl p-3"><Toggle on={r.enabled} onChange={(v) => set({ enabled: v })} text="Aktif" /></div>
        </div>
        <div className="mt-4 flex gap-2">
          {r.id && <button type="button" onClick={() => setR(blankRule())} className="surface-2 rounded-xl px-4 py-2 text-sm font-semibold">Batal</button>}
          <button disabled={pending || !r.itemId || !r.name.trim()} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-500 py-2 text-sm font-bold text-white disabled:opacity-50">
            <Gift size={16} /> {r.id ? "Simpan perubahan" : "Buat aturan"}
          </button>
        </div>
        {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-emerald-500" : "text-red-500"}`}>{msg.t}</p>}
      </form>

      <div className={card}>
        <h2 className="mb-3 font-bold">Aturan ({rules.length})</h2>
        <ul className="space-y-2.5">
          {rules.map((x) => {
            const s = status(x.enabled, x.startAt, x.endAt);
            return (
              <li key={x.id} className="surface-2 rounded-xl p-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-1.5 py-px text-[10px] font-bold text-white ${s.cls}`}>{s.text}</span>
                      <p className="truncate text-sm font-semibold">{x.name}</p>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      {x.kind === "tag" && catalog.tags[x.itemId]
                        ? <TagChip tag={catalog.tags[x.itemId]} />
                        : x.kind === "banner" && catalog.banners[x.itemId]
                          ? <span className="h-4 w-10 rounded" style={bannerStyle(catalog.banners[x.itemId])} />
                          : null}
                      <span className="muted">{x.kind === "tag" ? "Tag" : "Banner"} “{itemName(x)}” · diberikan ke <b>{x.granted}</b> akun</span>
                    </div>
                    <p className="muted mt-1 flex items-center gap-1 text-[11px]"><CalendarClock size={12} /> {fmt(x.startAt)} → {x.endAt ? fmt(x.endAt) : "tanpa batas"}</p>
                  </div>
                  <button onClick={() => setR({ ...x })} className="muted hover:text-brand-500" aria-label="Edit"><Pencil size={15} /></button>
                  <button
                    aria-label="Hapus"
                    className="muted hover:text-red-500"
                    onClick={async () => {
                      if (await dialog.confirm({ title: `Hapus aturan "${x.name}"?`, message: "Item yang sudah diberikan tetap dimiliki user.", confirmText: "Hapus", tone: "danger" }))
                        start(async () => { await deleteRuleAction(x.id); router.refresh(); });
                    }}
                  ><Trash2 size={15} /></button>
                </div>
                <button
                  disabled={pending}
                  onClick={async () => {
                    const ok = await dialog.confirm({
                      title: "Terapkan ke akun lama?",
                      message: `Berikan "${itemName(x)}" ke semua akun yang terakhir aktif antara ${fmt(x.startAt)} dan ${x.endAt ? fmt(x.endAt) : "sekarang"}.`,
                      confirmText: "Terapkan",
                      tone: "info",
                    });
                    if (!ok) return;
                    start(async () => {
                      const res = await applyRuleToPastAction(x.id);
                      await dialog.alert({ title: res.ok ? "Selesai" : "Gagal", message: res.ok ? `Diberikan ke ${res.granted} akun baru.` : res.error, tone: res.ok ? "success" : "danger" });
                      router.refresh();
                    });
                  }}
                  className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-brand-500 hover:underline"
                >
                  <History size={13} /> Terapkan juga ke akun yang sudah aktif di periode ini
                </button>
              </li>
            );
          })}
          {!rules.length && <li className="muted text-sm">Belum ada aturan.</li>}
        </ul>
      </div>
    </div>
  );
}
