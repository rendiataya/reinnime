"use server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import * as store from "@/lib/db";
import { isEmbedAlive } from "@/lib/scraper";

async function requireUser() {
  const s = await auth();
  if (!s?.user?.email) throw new Error("UNAUTHORIZED");
  return s.user as { email: string; name?: string | null; image?: string | null };
}

const okTarget = (t: string) => /^[a-z0-9:_-]{1,200}$/i.test(t);
const okSlug = (t: string) => /^[a-z0-9_-]{1,200}$/i.test(t);

export async function toggleLikeAction(target: string, opts?: { animeSlug?: string; title?: string; image?: string }) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  const animeSlug = opts?.animeSlug && okSlug(opts.animeSlug) ? opts.animeSlug : undefined;
  const meta = opts?.title && opts?.image
    ? { title: String(opts.title).slice(0, 200), image: String(opts.image).slice(0, 500) }
    : undefined;
  const r = await store.toggleLike(target, u.email, animeSlug, meta);
  revalidatePath("/");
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

const okId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function addCommentAction(target: string, text: string, parentId?: string) {
  if (!okTarget(target)) throw new Error("bad target");
  if (parentId && !okId(parentId)) throw new Error("bad parent");
  const u = await requireUser();
  const body = String(text).trim().slice(0, 1000);
  if (!body) throw new Error("empty");
  return store.addComment(u.email, target, body, { name: u.name, image: u.image }, parentId);
}

export async function toggleCommentLikeAction(target: string, commentId: string) {
  if (!okTarget(target) || !okId(commentId)) throw new Error("bad input");
  const u = await requireUser();
  return store.toggleCommentLike(target, commentId, u.email);
}

export async function deleteCommentAction(target: string, id: string) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  return store.deleteComment(target, id, u.email);
}

/** Health-check embed URLs in the background (the watch page no longer waits for this). */
export async function probeServersAction(urls: string[]) {
  const list = urls.filter((u) => typeof u === "string" && /^https:\/\//.test(u)).slice(0, 12);
  return Promise.all(list.map((u) => isEmbedAlive(u)));
}

export async function watchBeatAction() {
  const s = await auth();
  if (!s?.user?.email) return null;
  const p = await store.addWatchBeat(s.user.email);
  return { level: p.level, xp: p.xp };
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
  revalidatePath("/", "layout");
  return { ok: true };
}
