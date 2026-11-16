"use server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import * as store from "@/lib/db";
import { can, untilText, type Perm } from "@/lib/perms";
import { getAnime, isEmbedAlive } from "@/lib/scraper";
import { DEV_TAG_ID } from "@/lib/devtag";

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

/** Revalidate cached pages and bump the live-update version so open tabs refresh. */
async function changed(path = "/", type?: "layout" | "page") {
  revalidatePath(path, type);
  await store.bumpVersion();
}

/** Signed-in, not-blocked user. Throws for anonymous/blocked (UI never offers these then). */
async function requireUser() {
  const s = await auth();
  if (!s?.user?.email) throw new Error("UNAUTHORIZED");
  const u = s.user as { email: string; name?: string | null; image?: string | null };
  const p = await store.getProfile(u.email, u);
  if (p.blocked) throw new Error("BLOCKED");
  return { ...u, profile: p };
}

async function requirePerm(perm: Perm) {
  const u = await requireUser();
  if (!can(u.profile.role, perm)) throw new Error("FORBIDDEN");
  return u;
}

// slugs may contain symbols from the source (e.g. "yuru-camp△-season-2"); allow any
// printable characters except whitespace and URL/HTML-significant ones
const SLUG_CHARS = "[^\\s/?#%<>\"'\\\\]";
const okTarget = (t: string) => typeof t === "string" && new RegExp(`^${SLUG_CHARS}{1,220}$`, "u").test(t);
const okSlug = (t: string) => typeof t === "string" && new RegExp(`^${SLUG_CHARS}{1,200}$`, "u").test(t) && !t.includes(":");
const okId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
const okUid = (id: string) => /^[0-9a-f]{16}$/.test(id);
const okItem = (id: string) => /^[a-z0-9_-]{1,40}$/i.test(id);
const okColor = (c: unknown) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

/* ---------- likes / watchlist ---------- */

export async function toggleLikeAction(target: string, opts?: { animeSlug?: string; title?: string; image?: string }) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  const animeSlug = opts?.animeSlug && okSlug(opts.animeSlug) ? opts.animeSlug : undefined;
  const meta = opts?.title && opts?.image
    ? { title: String(opts.title).slice(0, 200), image: String(opts.image).slice(0, 500) }
    : undefined;
  const r = await store.toggleLike(target, u.email, animeSlug, meta);
  await changed("/");
  return r;
}

export async function toggleWatchlistAction(item: { slug: string; title: string; image: string }) {
  if (!okSlug(item.slug)) throw new Error("bad slug");
  const u = await requireUser();
  return store.toggleWatchlist(u.email, {
    slug: item.slug,
    title: String(item.title).slice(0, 200),
    image: String(item.image).slice(0, 500),
  });
}

export async function toggleFavoriteAction(item: { slug: string; title: string; image: string }): Promise<Res<{ on: boolean }>> {
  if (!okSlug(item.slug)) return fail("Anime tidak valid.");
  const u = await requireUser();
  const r = await store.toggleFavorite(u.profile.uid, {
    slug: item.slug,
    title: String(item.title).slice(0, 200),
    image: String(item.image).slice(0, 500),
  });
  if (r === "full") return fail(`Favorit maksimal ${store.MAX_FAVORITES} anime.`);
  await store.bumpVersion();
  return { ok: true, on: r };
}

/* ---------- comments ---------- */

export async function addCommentAction(
  target: string,
  text: string,
  parentId?: string,
  gift?: { kind: "banner" | "tag"; itemId: string; total: number },
): Promise<Res<{ comment: store.Comment }>> {
  if (!okTarget(target)) return fail("Target tidak valid.");
  if (parentId && !okId(parentId)) return fail("Komentar induk tidak valid.");
  const u = await requireUser();
  if (store.isMuted(u.profile)) return fail(`Kamu sedang di-mute. Coba lagi dalam ${untilText(u.profile.mutedUntil)}.`);
  const body = String(text).trim().slice(0, 1000);
  if (!body && !gift) return fail("Komentar kosong.");

  let spec: store.GiftSpec | undefined;
  if (gift) {
    if (!can(u.profile.role, "gift")) return fail("Kamu tidak punya izin memberi hadiah.");
    const total = Math.floor(Number(gift.total));
    if (!okItem(gift.itemId) || !(total >= 1 && total <= 1000)) return fail("Hadiah tidak valid.");
    const cat = await store.getCatalog();
    if (gift.kind === "banner" ? !cat.banners[gift.itemId] : !cat.tags[gift.itemId]) return fail("Item tidak ditemukan.");
    if (gift.kind === "tag" && cat.tags[gift.itemId]?.system) return fail("Tag sistem tidak bisa dijadikan hadiah.");
    spec = { kind: gift.kind, itemId: gift.itemId, total };
  }
  const comment = await store.addComment(u.email, target, body || "🎁", { name: u.name, image: u.image }, parentId, spec);
  await store.bumpVersion();
  return { ok: true, comment };
}

export async function toggleCommentLikeAction(target: string, commentId: string) {
  if (!okTarget(target) || !okId(commentId)) throw new Error("bad input");
  const u = await requireUser();
  const r = await store.toggleCommentLike(target, commentId, u.email);
  await store.bumpVersion();
  return r;
}

export async function deleteCommentAction(target: string, id: string) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  const ok = await store.deleteComment(target, id, u.email);
  if (ok) await store.bumpVersion();
  return ok;
}

export async function claimGiftAction(target: string, commentId: string) {
  if (!okTarget(target) || !okId(commentId)) return fail("Input tidak valid.");
  const s = await auth();
  if (!s?.user?.email) return fail("Masuk dulu untuk klaim hadiah.");
  const p = await store.getProfile(s.user.email);
  if (p.blocked) return fail("Akun diblokir.");
  const r = await store.claimGift(target, commentId, s.user.email);
  if (r.ok) await changed("/profile");
  return r;
}

/* ---------- moderation (DEV) ---------- */

async function moderationTarget(uid: string) {
  if (!okUid(uid)) throw new Error("bad uid");
  const me = await requirePerm("moderate");
  if (uid === me.profile.uid) return { me, error: "Tidak bisa memoderasi akun sendiri." };
  const target = await store.getProfileByUid(uid);
  if (store.isProtected(uid) || target?.dev) return { me, error: "Akun DEV tidak bisa dimoderasi." };
  return { me, error: null };
}

export async function muteUserAction(uid: string, minutes: number): Promise<Res> {
  const { error } = await moderationTarget(uid);
  if (error) return fail(error);
  const m = Math.floor(Number(minutes));
  if (!(m >= 0 && m <= 525_600)) return fail("Durasi tidak valid.");
  await store.setMute(uid, m);
  await changed("/", "layout");
  return { ok: true };
}

export async function blockUserAction(uid: string, blocked: boolean): Promise<Res> {
  const { error } = await moderationTarget(uid);
  if (error) return fail(error);
  await store.setBlocked(uid, blocked);
  await changed("/", "layout");
  return { ok: true };
}

export async function setRoleAction(uid: string, role: store.Role): Promise<Res> {
  if (!okUid(uid) || !["admin", "user"].includes(role))
    return fail(role === "dev" ? "Tag DEV hanya bisa dipasang lewat perintah di server (npm run tag)." : "Input tidak valid.");
  const me = await requirePerm("roles");
  if (uid === me.profile.uid) return fail("Tidak bisa mengubah role sendiri.");
  const target = await store.getProfileByUid(uid);
  if (store.isProtected(uid) || target?.dev) return fail("Tag DEV hanya bisa dilepas lewat perintah di server (npm run tag).");
  await store.setRole(uid, role);
  await changed("/", "layout");
  return { ok: true };
}

/* ---------- items given to users (DEV) ---------- */

export async function setUserItemAction(uid: string, kind: "tag" | "banner", itemId: string, give: boolean): Promise<Res> {
  if (!okUid(uid) || !okItem(itemId)) return fail("Input tidak valid.");
  if (kind === "tag" && itemId === DEV_TAG_ID) return fail("Tag DEV hanya bisa dipasang/dilepas lewat perintah di server.");
  await requirePerm(kind === "tag" ? "tags" : "banners");
  if (kind === "tag") await (give ? store.giveTag(uid, itemId) : store.takeTag(uid, itemId));
  else await (give ? store.giveBanner(uid, itemId) : store.takeBanner(uid, itemId));
  await changed("/", "layout");
  return { ok: true };
}

/** Owner picks the ONE tag shown next to their name (null = no tag). */
export async function setActiveTagAction(tagId: string | null): Promise<Res> {
  const u = await requireUser();
  if (tagId !== null && !okItem(tagId)) return fail("Tag tidak valid.");
  try {
    await store.setActiveTag(u.profile.uid, tagId);
  } catch {
    return fail("Kamu belum memiliki tag ini.");
  }
  await changed("/", "layout");
  return { ok: true };
}

/** Owner picks which of their banners is shown (null = none). DEV may set it for anyone. */
export async function setActiveBannerAction(bannerId: string | null, uid?: string): Promise<Res> {
  const u = await requireUser();
  let who = u.profile.uid;
  if (uid && uid !== who) {
    if (!okUid(uid) || !can(u.profile.role, "banners")) return fail("Tidak diizinkan.");
    who = uid;
  }
  if (bannerId !== null && !okItem(bannerId)) return fail("Banner tidak valid.");
  try {
    await store.setActiveBanner(who, bannerId);
  } catch {
    return fail("Banner ini belum dimiliki.");
  }
  await changed("/", "layout");
  return { ok: true };
}

/* ---------- catalog: custom tags & banners (DEV) ---------- */

const ICONS = ["", "star", "crown", "shield", "zap", "heart", "flame", "sparkles", "gem", "code", "music", "gamepad"];
const STYLES = ["solid", "gradient", "outline", "glow", "shine"];
const slugId = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "item";

export async function saveTagAction(input: Partial<store.Tag>): Promise<Res<{ tag: store.Tag }>> {
  await requirePerm("tags");
  const label = String(input.label || "").trim().slice(0, 20);
  if (!label) return fail("Nama tag wajib diisi.");
  if (!okColor(input.color) || !okColor(input.bg) || (input.bg2 && !okColor(input.bg2))) return fail("Warna tidak valid.");
  if (!STYLES.includes(String(input.style))) return fail("Gaya tidak valid.");
  if (input.icon && !ICONS.includes(input.icon)) return fail("Ikon tidak valid.");
  const id = input.id && okItem(input.id) ? input.id : `${slugId(label)}-${Math.random().toString(36).slice(2, 6)}`;
  const tag: store.Tag = {
    id, label, color: input.color!, bg: input.bg!, bg2: input.bg2 || undefined,
    style: input.style as store.TagStyle, icon: input.icon || undefined,
    system: id === DEV_TAG_ID || undefined,
  };
  await store.saveTag(tag);
  await changed("/", "layout");
  return { ok: true, tag };
}

export async function deleteTagAction(id: string): Promise<Res> {
  if (!okItem(id)) return fail("Input tidak valid.");
  if (id === DEV_TAG_ID) return fail("Tag DEV adalah tag sistem dan tidak bisa dihapus.");
  await requirePerm("tags");
  await store.deleteTag(id);
  await changed("/", "layout");
  return { ok: true };
}

const MAX_BANNER_IMG = 450_000; // ~330 KB JPEG as data URL

export async function saveBannerAction(input: Partial<store.Banner>): Promise<Res<{ banner: store.Banner }>> {
  await requirePerm("banners");
  const name = String(input.name || "").trim().slice(0, 40);
  if (!name) return fail("Nama banner wajib diisi.");
  const kind = input.kind === "image" ? "image" : "gradient";
  const colors = (input.colors || []).filter(okColor).slice(0, 3);
  if (kind === "gradient" && colors.length < 2) return fail("Pilih minimal 2 warna.");
  let image: string | undefined;
  if (kind === "image") {
    image = String(input.image || "");
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_BANNER_IMG)
      return fail("Gambar banner tidak valid atau terlalu besar.");
  }
  const id = input.id && okItem(input.id) ? input.id : `${slugId(name)}-${Math.random().toString(36).slice(2, 6)}`;
  const banner: store.Banner = {
    id, name, kind,
    colors: colors.length ? colors : ["#3b82f6", "#9333ea"],
    angle: Math.max(0, Math.min(360, Math.round(Number(input.angle) || 135))),
    image,
    dim: Math.max(0, Math.min(0.8, Number(input.dim) || 0)),
  };
  await store.saveBanner(banner);
  await changed("/", "layout");
  return { ok: true, banner };
}

export async function deleteBannerAction(id: string): Promise<Res> {
  if (!okItem(id)) return fail("Input tidak valid.");
  await requirePerm("banners");
  await store.deleteBanner(id);
  await changed("/", "layout");
  return { ok: true };
}

/* ---------- announcements (DEV) ---------- */

const MAX_ANN_IMG = 600_000; // ~450 KB JPEG as data URL
const TONES = ["brand", "info", "success", "warning", "danger", "promo"];
const okTime = (t: unknown) => Number.isFinite(Number(t)) && Number(t) >= 0 && Number(t) < 4_102_444_800_000;

export async function saveAnnouncementAction(input: Partial<store.Announcement>): Promise<Res<{ ann: store.Announcement }>> {
  await requirePerm("announce");
  const title = String(input.title || "").trim().slice(0, 120);
  const body = String(input.body || "").trim().slice(0, 600);
  const image = input.image ? String(input.image) : undefined;
  if (image && (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > MAX_ANN_IMG))
    return fail("Gambar tidak valid atau terlalu besar.");
  if (!title && !body && !image) return fail("Isi judul, teks, atau gambar.");
  const linkUrl = String(input.linkUrl || "").trim();
  if (linkUrl && !/^(https?:\/\/|\/)[^\s]*$/i.test(linkUrl)) return fail("Link harus diawali https:// atau /");
  if (!TONES.includes(String(input.tone))) return fail("Warna tidak valid.");
  if (!okTime(input.startAt) || !okTime(input.endAt)) return fail("Waktu tidak valid.");
  const startAt = Number(input.startAt) || 0;
  const endAt = Number(input.endAt) || 0;
  if (endAt && startAt && endAt <= startAt) return fail("Waktu selesai harus setelah waktu mulai.");
  const old = input.id && okItem(input.id) ? input.id : null;

  // optional gift (total 0 = unlimited)
  let gift: store.Announcement["gift"];
  if (input.gift) {
    const g = input.gift;
    const total = Math.floor(Number(g.total));
    if (!(g.kind === "tag" || g.kind === "banner") || !okItem(g.itemId) || !(total >= 0 && total <= 100_000))
      return fail("Hadiah tidak valid.");
    const cat = await store.getCatalog();
    if (g.kind === "banner" ? !cat.banners[g.itemId] : !cat.tags[g.itemId] || cat.tags[g.itemId].system)
      return fail("Item hadiah tidak ditemukan.");
    const prev = old ? (await store.listAnnouncements()).find((a) => a.id === old)?.gift : undefined;
    const same = prev && prev.kind === g.kind && prev.itemId === g.itemId && prev.total === total;
    gift = { kind: g.kind, itemId: g.itemId, total, rev: same ? prev.rev : Date.now() };
  }

  const ann: store.Announcement = {
    gift,
    id: old || `ann-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    title, body, image,
    imageOnly: !!image && !!input.imageOnly,
    linkUrl: linkUrl || undefined,
    linkText: String(input.linkText || "").trim().slice(0, 30) || undefined,
    tone: input.tone as store.AnnTone,
    startAt, endAt,
    enabled: input.enabled !== false,
    dismissible: input.dismissible !== false,
    createdAt: Number(input.createdAt) || Date.now(),
  };
  const prevRev = old ? (await store.listAnnouncements()).find((a) => a.id === old)?.gift?.rev : undefined;
  await store.saveAnnouncement(ann);
  if (ann.gift && ann.gift.rev !== prevRev) await store.initAnnouncementGift(ann);
  await changed("/");
  return { ok: true, ann };
}

export async function claimAnnouncementGiftAction(annId: string) {
  if (!okItem(annId)) return fail("Input tidak valid.");
  const s = await auth();
  if (!s?.user?.email) return fail("Masuk dulu untuk klaim hadiah.");
  const p = await store.getProfile(s.user.email);
  if (p.blocked) return fail("Akun diblokir.");
  const r = await store.claimAnnouncementGift(annId, s.user.email);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function deleteAnnouncementAction(id: string): Promise<Res> {
  if (!okItem(id)) return fail("Input tidak valid.");
  await requirePerm("announce");
  await store.deleteAnnouncement(id);
  await changed("/");
  return { ok: true };
}

/* ---------- auto rewards (DEV) ---------- */

export async function saveRuleAction(input: Partial<store.AutoRule>): Promise<Res<{ rule: store.AutoRule }>> {
  await requirePerm("rewards");
  const name = String(input.name || "").trim().slice(0, 60);
  if (!name) return fail("Nama aturan wajib diisi.");
  const kind = input.kind === "banner" ? "banner" : "tag";
  const itemId = String(input.itemId || "");
  if (!okItem(itemId)) return fail("Pilih tag atau banner.");
  const cat = await store.getCatalog();
  if (kind === "tag" ? !cat.tags[itemId] || cat.tags[itemId].system : !cat.banners[itemId]) return fail("Item tidak valid.");
  if (!okTime(input.startAt) || !okTime(input.endAt)) return fail("Waktu tidak valid.");
  const startAt = Number(input.startAt) || Date.now();
  const endAt = Number(input.endAt) || 0;
  if (endAt && endAt <= startAt) return fail("Waktu selesai harus setelah waktu mulai.");
  const old = input.id && okItem(input.id) ? input.id : null;
  const rule: store.AutoRule = {
    id: old || `rule-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name, kind, itemId, startAt, endAt,
    enabled: input.enabled !== false,
    createdAt: Number(input.createdAt) || Date.now(),
  };
  await store.saveRule(rule);
  return { ok: true, rule };
}

export async function deleteRuleAction(id: string): Promise<Res> {
  if (!okItem(id)) return fail("Input tidak valid.");
  await requirePerm("rewards");
  await store.deleteRule(id);
  return { ok: true };
}

export async function applyRuleToPastAction(id: string): Promise<Res<{ granted: number }>> {
  if (!okItem(id)) return fail("Input tidak valid.");
  await requirePerm("rewards");
  const granted = await store.applyRuleToPast(id);
  await changed("/", "layout");
  return { ok: true, granted };
}

/* ---------- misc ---------- */

/** Health-check embed URLs in the background (the watch page no longer waits for this). */
export async function probeServersAction(urls: string[]) {
  const list = urls.filter((u) => typeof u === "string" && /^https:\/\//.test(u)).slice(0, 12);
  return Promise.all(list.map((u) => isEmbedAlive(u)));
}

/**
 * Heartbeat from the watch page (every minute while visible). Credits XP and records
 * watch history / per-episode progress for the episode being watched.
 */
export async function watchBeatAction(ep?: { slug: string; animeSlug?: string; title: string }) {
  const s = await auth();
  if (!s?.user?.email) return null;
  const { profile, credit } = await store.addWatchBeat(s.user.email);
  if (profile.blocked) return null;
  if (ep && okSlug(ep.slug) && ep.animeSlug && okSlug(ep.animeSlug)) {
    const a = await getAnime(ep.animeSlug).catch(() => null);
    const epTitle = String(ep.title).slice(0, 200);
    await store.recordWatch(
      profile.uid,
      {
        animeSlug: ep.animeSlug,
        animeTitle: a?.title || epTitle.replace(/\s*Episode\s*[\d.]+.*$/i, ""),
        image: a?.image || "",
        epSlug: ep.slug,
        epNumber: epTitle.match(/Episode\s*([\d.]+)/i)?.[1] || "",
        epTitle,
      },
      credit,
    ).catch(() => {});
  }
  return { level: profile.level, xp: profile.xp, credit };
}

export async function deleteHistoryAction(animeSlug: string): Promise<Res> {
  if (!okSlug(animeSlug)) return fail("Input tidak valid.");
  const u = await requireUser();
  await store.deleteHistory(u.profile.uid, animeSlug);
  await changed("/history");
  return { ok: true };
}

const MAX_AVATAR = 80_000; // ~60 KB JPEG as base64 data URL

export async function updateProfileAction(data: { name?: string; image?: string | null }) {
  const u = await requireUser();
  const patch: { name?: string; image?: string | null } = {};
  if (data.name !== undefined) {
    const name = String(data.name).replace(/\s+/g, " ").trim().slice(0, 32);
    if (name.length < 2) return { ok: false, error: "Nama minimal 2 karakter." };
    patch.name = name;
  }
  if (data.image !== undefined) {
    if (data.image === null) patch.image = null;
    else if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image) || data.image.length > MAX_AVATAR)
      return { ok: false, error: "Foto tidak valid atau terlalu besar." };
    else patch.image = data.image;
  }
  await store.updateProfile(u.email, patch);
  await changed("/", "layout");
  return { ok: true };
}

/** Latest comments for a page (polled by the comment section so new ones appear live). */
export async function getCommentsAction(target: string) {
  if (!okTarget(target)) return null;
  const { getMe } = await import("@/lib/me");
  const me = await getMe().catch(() => null);
  return store.getComments(target, me?.uid);
}
