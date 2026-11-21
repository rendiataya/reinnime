"use client";
import { Camera, Check, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { updateProfileAction } from "@/lib/actions";
import UserBadge, { Avatar } from "@/components/UserBadge";

/** Square-crop and shrink the picked photo to 160px JPEG so it fits comfortably in Redis. */
async function toAvatarDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const size = 160;
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  for (const q of [0.85, 0.7, 0.55]) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 75_000) return url;
  }
  return c.toDataURL("image/jpeg", 0.4);
}

export default function ProfileEditor({ name, image, level, dev, streak = 0 }: { name: string; image?: string; level: number; dev: boolean; streak?: number }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(name);
  const [preview, setPreview] = useState(image);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = (data: { name?: string; image?: string | null }, okText: string) =>
    start(async () => {
      const r = await updateProfileAction(data);
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error || "Gagal menyimpan." });
      if (r.ok) router.refresh();
    });

  return (
    <div className="surface bordered rounded-2xl border p-5">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group relative shrink-0 rounded-full"
          aria-label="Ganti foto profil"
        >
          <Avatar src={preview} name={draft || name} size={76} />
          <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition group-hover:opacity-100">
            <Camera size={22} />
          </span>
          <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-[var(--surface)] bg-brand-500 text-white">
            {pending ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: "Maksimal 10 MB." });
            try {
              const url = await toAvatarDataUrl(f);
              setPreview(url);
              save({ image: url }, "Foto profil diperbarui.");
            } catch {
              setMsg({ ok: false, text: "Gambar tidak bisa dibaca." });
            }
          }}
        />
        <div className="min-w-0">
          <UserBadge name={name} level={level} dev={dev} streak={streak} className="text-lg" />
          <div className="mt-2 flex gap-3 text-xs">
            <button type="button" onClick={() => fileRef.current?.click()} className="font-semibold text-brand-500">Ganti foto</button>
            {preview && (
              <button
                type="button"
                onClick={() => { setPreview(undefined); save({ image: null }, "Foto profil dihapus."); }}
                className="muted flex items-center gap-1 hover:text-brand-500"
              >
                <Trash2 size={12} /> Hapus foto
              </button>
            )}
          </div>
        </div>
      </div>

      <form
        className="mt-5"
        onSubmit={(e) => { e.preventDefault(); save({ name: draft }, "Nama diperbarui."); }}
      >
        <label className="muted mb-1.5 block text-xs font-semibold uppercase tracking-wide">Nama tampilan</label>
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={32}
            className="surface-2 h-10 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none focus:ring-2 focus:ring-brand-500"
          />
          <button
            disabled={pending || draft.trim() === name || draft.trim().length < 2}
            className="flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white disabled:opacity-50"
          >
            <Check size={16} /> Simpan
          </button>
        </div>
      </form>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-500" : "text-red-500"}`}>{msg.text}</p>}
    </div>
  );
}
