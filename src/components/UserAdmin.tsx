"use client";
import { Ban, Check, Clock, ShieldCheck, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setRoleAction, setUserItemAction } from "@/lib/actions";
import type { Banner, Tag } from "@/lib/db";
import { MUTE_OPTIONS, untilText } from "@/lib/perms";
import { useModeration } from "./ModMenu";
import TagChip, { bannerStyle } from "./TagChip";

export type AdminUser = {
  uid: string; name: string; role: string; tags: string[]; banners: string[];
  mutedUntil: number; blocked: boolean; protected: boolean;
};

/** Mute / block / role / tags / banners controls for one user. Used on profiles and in the dashboard. */
export default function UserAdmin({
  user, catalog, selfUid, compact,
}: { user: AdminUser; catalog: { tags: Record<string, Tag>; banners: Record<string, Banner> }; selfUid: string; compact?: boolean }) {
  const router = useRouter();
  const [u, setU] = useState(user);
  useEffect(() => setU(user), [user]);
  const [mins, setMins] = useState(MUTE_OPTIONS[0].min);
  const [custom, setCustom] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const mod = useModeration((patch) => setU((x) => ({ ...x, ...patch })));
  const locked = u.protected || u.role === "dev" || u.uid === selfUid;
  const userTags = Object.values(catalog.tags).filter((t) => !t.system);
  const muted = u.mutedUntil > Date.now();

  const toggleItem = (kind: "tag" | "banner", id: string) => {
    const has = kind === "tag" ? u.tags.includes(id) : u.banners.includes(id);
    start(async () => {
      const r = await setUserItemAction(u.uid, kind, id, !has);
      if (!r.ok) return setMsg(r.error);
      setU((x) => kind === "tag"
        ? { ...x, tags: has ? x.tags.filter((t) => t !== id) : [...x.tags, id] }
        : { ...x, banners: has ? x.banners.filter((b) => b !== id) : [...x.banners, id] });
      router.refresh();
    });
  };

  const btn = "flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition disabled:opacity-50";
  const h = "muted mb-1.5 text-[11px] font-semibold uppercase tracking-wide";

  return (
    <div className={`space-y-4 ${compact ? "" : "surface bordered rounded-2xl border p-4 md:p-5"}`}>
      {!compact && <h2 className="font-bold">Kontrol DEV</h2>}
      {locked && (
        <p className="muted text-xs">
          {u.uid === selfUid
            ? "Ini akunmu sendiri — moderasi dinonaktifkan."
            : "Akun DEV — tidak bisa dimoderasi. Tag DEV hanya bisa dilepas lewat perintah server (npm run tag)."}
        </p>
      )}

      {!locked && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className={h}>Mute {muted && <span className="text-amber-500">· aktif {untilText(u.mutedUntil)}</span>}</p>
            {muted ? (
              <button disabled={mod.pending} onClick={() => mod.unmute(u)} className={`${btn} surface-2`}><Volume2 size={14} /> Unmute</button>
            ) : (
              <div className="flex flex-wrap gap-2">
                <select
                  value={custom ? "custom" : mins}
                  onChange={(e) => { if (e.target.value === "custom") setCustom("15"); else { setCustom(""); setMins(Number(e.target.value)); } }}
                  className="surface-2 h-9 rounded-lg px-2 text-xs outline-none"
                >
                  {MUTE_OPTIONS.map((o) => <option key={o.min} value={o.min}>{o.label}</option>)}
                  <option value="custom">Kustom (menit)…</option>
                </select>
                {custom && (
                  <input
                    type="number" min={1} value={custom} onChange={(e) => setCustom(e.target.value)}
                    className="surface-2 h-9 w-20 rounded-lg px-2 text-xs outline-none" aria-label="Menit"
                  />
                )}
                <button
                  disabled={mod.pending}
                  onClick={() => mod.mute(u, custom ? Math.max(1, Number(custom) || 1) : mins)}
                  className={`${btn} bg-amber-500 text-white`}
                >
                  <Clock size={14} /> Mute
                </button>
              </div>
            )}
          </div>
          <div>
            <p className={h}>Blokir {u.blocked && <span className="text-red-500">· aktif</span>}</p>
            {u.blocked ? (
              <button disabled={mod.pending} onClick={() => mod.unblock(u)} className={`${btn} surface-2`}><ShieldCheck size={14} /> Buka blokir</button>
            ) : (
              <button disabled={mod.pending} onClick={() => mod.block(u)} className={`${btn} bg-red-500 text-white`}><Ban size={14} /> Blokir akun</button>
            )}
          </div>
          <div>
            <p className={h}>Role</p>
            <select
              value={u.role}
              disabled={pending}
              onChange={(e) => {
                const role = e.target.value as "dev" | "admin" | "user";
                start(async () => {
                  const r = await setRoleAction(u.uid, role);
                  if (!r.ok) return setMsg(r.error);
                  setU((x) => ({ ...x, role })); router.refresh();
                });
              }}
              className="surface-2 h-9 rounded-lg px-2 text-xs outline-none"
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <p className="muted mt-1 text-[11px]">DEV hanya bisa diberikan lewat perintah server.</p>
          </div>
        </div>
      )}

      <div>
        <p className={h}>Tag</p>
        <div className="flex flex-wrap gap-1.5">
          {userTags.length === 0 && <span className="muted text-xs">Belum ada tag. Buat di Dashboard → Tag.</span>}
          {userTags.map((t) => {
            const on = u.tags.includes(t.id);
            return (
              <button key={t.id} disabled={pending} onClick={() => toggleItem("tag", t.id)}
                className={`flex items-center gap-1 rounded-lg p-1 pr-2 text-xs ${on ? "ring-2 ring-brand-500" : "surface-2 opacity-70 hover:opacity-100"}`}>
                <TagChip tag={t} /> {on && <Check size={12} className="text-brand-500" />}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <p className={h}>Banner dimiliki</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.values(catalog.banners).length === 0 && <span className="muted text-xs">Belum ada banner. Buat di Dashboard → Banner.</span>}
          {Object.values(catalog.banners).map((b) => {
            const on = u.banners.includes(b.id);
            return (
              <button key={b.id} disabled={pending} onClick={() => toggleItem("banner", b.id)}
                className={`flex items-center gap-1.5 rounded-lg p-1 pr-2 text-xs ${on ? "ring-2 ring-brand-500" : "surface-2 opacity-70 hover:opacity-100"}`}>
                <span className="h-5 w-12 rounded" style={bannerStyle(b)} /> {b.name} {on && <Check size={12} className="text-brand-500" />}
              </button>
            );
          })}
        </div>
      </div>
      {msg && <p className="text-xs text-red-500">{msg}</p>}
    </div>
  );
}
