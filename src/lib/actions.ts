"use server";
import { auth } from "@/auth";
import * as store from "@/lib/db";

async function requireUser() {
  const s = await auth();
  if (!s?.user?.email) throw new Error("UNAUTHORIZED");
  return s.user as { email: string; name?: string | null; image?: string | null };
}

const okTarget = (t: string) => /^[a-z0-9:_-]{1,200}$/i.test(t);

export async function toggleLikeAction(target: string, meta?: { title: string; image: string }) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  const m = meta && target.startsWith("anime:")
    ? { slug: target.slice(6), title: String(meta.title).slice(0, 200), image: String(meta.image).slice(0, 500) }
    : undefined;
  return store.toggleLike(target, u.email, m);
}

export async function toggleWatchlistAction(item: { slug: string; title: string; image: string }) {
  if (!okTarget(item.slug)) throw new Error("bad slug");
  const u = await requireUser();
  return store.toggleWatchlist(u.email, {
    slug: item.slug,
    title: String(item.title).slice(0, 200),
    image: String(item.image).slice(0, 500),
  });
}

export async function addCommentAction(target: string, text: string) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  const body = String(text).trim().slice(0, 1000);
  if (!body) throw new Error("empty");
  return store.addComment(target, { user: u.email, name: u.name || "User", image: u.image || undefined, text: body });
}

export async function deleteCommentAction(target: string, id: string) {
  if (!okTarget(target)) throw new Error("bad target");
  const u = await requireUser();
  return store.deleteComment(target, id, u.email);
}
