import "server-only";
import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

/**
 * Tiny storage layer. Uses Upstash Redis when env vars are set (production on Vercel),
 * otherwise an in-memory fallback so `npm run dev` works without setup.
 */
type Store = {
  sadd(k: string, v: string): Promise<unknown>;
  srem(k: string, v: string): Promise<unknown>;
  sismember(k: string, v: string): Promise<number | boolean>;
  scard(k: string): Promise<number>;
  smembers(k: string): Promise<string[]>;
  hset(k: string, v: Record<string, string | number>): Promise<unknown>;
  hdel(k: string, f: string): Promise<unknown>;
  hgetall(k: string): Promise<Record<string, unknown> | null>;
  hincrby(k: string, f: string, n: number): Promise<number>;
  lpush(k: string, v: string): Promise<unknown>;
  lrange(k: string, a: number, b: number): Promise<unknown[]>;
  lrem(k: string, c: number, v: string): Promise<unknown>;
  zincrby(k: string, n: number, m: string): Promise<unknown>;
  zrange(k: string, a: number, b: number, o: { rev: true; withScores: true }): Promise<(string | number)[]>;
  zmscore(k: string, m: string[]): Promise<(number | null)[] | null>;
  hmget(k: string, ...f: string[]): Promise<Record<string, unknown> | null>;
};

function memory(): Store {
  const g = globalThis as unknown as { __mem?: Map<string, unknown> };
  const m = (g.__mem ??= new Map());
  const set = (k: string) => (m.get(k) as Set<string>) ?? (m.set(k, new Set()), m.get(k) as Set<string>);
  const hash = (k: string) => (m.get(k) as Map<string, string>) ?? (m.set(k, new Map()), m.get(k) as Map<string, string>);
  const list = (k: string) => (m.get(k) as string[]) ?? (m.set(k, []), m.get(k) as string[]);
  return {
    async sadd(k, v) { set(k).add(v); },
    async srem(k, v) { set(k).delete(v); },
    async sismember(k, v) { return set(k).has(v); },
    async scard(k) { return set(k).size; },
    async smembers(k) { return [...set(k)]; },
    async hset(k, v) { for (const [f, x] of Object.entries(v)) hash(k).set(f, String(x)); },
    async hdel(k, f) { hash(k).delete(f); },
    async hgetall(k) { return m.has(k) ? Object.fromEntries(hash(k)) : null; },
    async hincrby(k, f, n) { const v = Number(hash(k).get(f) || 0) + n; hash(k).set(f, String(v)); return v; },
    async lpush(k, v) { list(k).unshift(v); },
    async lrange(k, a, b) { return list(k).slice(a, b < 0 ? undefined : b + 1); },
    async lrem(k, _c, v) { const l = list(k); const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); },
    async zincrby(k, n, mem) { const h = hash(k); h.set(mem, String(Number(h.get(mem) || 0) + n)); },
    async zrange(k, a, b) {
      const sorted = [...hash(k)].map(([x, s]) => [x, Number(s)] as const).filter(([, s]) => s > 0).sort((x, y) => y[1] - x[1]);
      return sorted.slice(a, b + 1).flat();
    },
    async zmscore(k, ms) { const h = hash(k); return ms.map((x) => (h.has(x) ? Number(h.get(x)) : null)); },
    async hmget(k, ...f) { const h = hash(k); return Object.fromEntries(f.map((x) => [x, h.get(x) ?? null])); },
  };
}

// Vercel's Upstash integration names them KV_REST_API_*; a manual Upstash setup uses UPSTASH_REDIS_REST_*.
const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const db: Store =
  redisUrl && redisToken ? (new Redis({ url: redisUrl, token: redisToken }) as unknown as Store) : memory();

/** Upstash auto-deserializes JSON values, the memory store does not. */
const parse = <T>(v: unknown): T => (typeof v === "string" ? JSON.parse(v) : v) as T;

/* ---------- users / profiles / levels ---------- */

/** Public user id — a hash of the email, so emails are never sent to other visitors. */
export const uidOf = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16);

const DEV_UIDS = new Set(
  (process.env.DEV_EMAILS || "").split(",").map((e) => e.trim()).filter(Boolean).map(uidOf),
);

export const XP_PER_COMMENT = 10;
export const SECONDS_PER_XP = 60; // 1 XP per minute watched

export function levelInfo(xp: number) {
  // XP needed to *reach* level L = 10 * (L-1)^2  → Lv2 @10, Lv3 @40, Lv5 @160, Lv10 @810
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 10)) + 1;
  const cur = 10 * (level - 1) ** 2;
  const next = 10 * level ** 2;
  return { level, xp, cur, next, progress: (xp - cur) / (next - cur) };
}

export type Profile = {
  uid: string;
  name: string;
  image?: string;
  watchSec: number;
  comments: number;
  xp: number;
  level: number;
  dev: boolean;
};

function toProfile(uid: string, h: Record<string, unknown> | null, fallback?: { name?: string | null; image?: string | null }): Profile {
  const watchSec = Number(h?.watchSec || 0);
  const comments = Number(h?.comments || 0);
  const xp = Math.floor(watchSec / SECONDS_PER_XP) + comments * XP_PER_COMMENT;
  return {
    uid,
    name: String(h?.name || fallback?.name || "User"),
    image: (h?.image as string) || fallback?.image || undefined,
    watchSec,
    comments,
    xp,
    level: levelInfo(xp).level,
    dev: DEV_UIDS.has(uid),
  };
}

export async function getProfile(email: string, fallback?: { name?: string | null; image?: string | null }) {
  const uid = uidOf(email);
  return toProfile(uid, await db.hgetall(`u:${uid}`), fallback);
}

export async function getProfiles(uids: string[]): Promise<Record<string, Profile>> {
  const unique = [...new Set(uids)];
  const rows = await Promise.all(unique.map((u) => db.hgetall(`u:${u}`)));
  return Object.fromEntries(unique.map((u, i) => [u, toProfile(u, rows[i])]));
}

export async function updateProfile(email: string, data: { name?: string; image?: string | null }) {
  const uid = uidOf(email);
  const patch: Record<string, string> = {};
  if (data.name !== undefined) patch.name = data.name;
  if (data.image !== undefined) {
    if (data.image === null) await db.hdel(`u:${uid}`, "image");
    else patch.image = data.image;
  }
  if (Object.keys(patch).length) await db.hset(`u:${uid}`, patch);
}

/**
 * Called by the watch page every ~60s while the tab is visible. Only credits time that has
 * really passed since the previous beat (max 75s), so spamming the endpoint gives nothing.
 */
export async function addWatchBeat(email: string) {
  const uid = uidOf(email);
  const key = `u:${uid}`;
  const h = (await db.hgetall(key)) || {};
  const now = Date.now();
  const last = Number(h.lastBeat || 0);
  const gap = (now - last) / 1000;
  await db.hset(key, { lastBeat: now });
  if (!last || gap < 45) return toProfile(uid, h);
  const credit = Math.min(Math.round(gap), 75);
  if (gap > 150) return toProfile(uid, h); // tab was idle / closed — don't credit the gap
  await db.hincrby(key, "watchSec", credit);
  return toProfile(uid, { ...h, watchSec: Number(h.watchSec || 0) + credit });
}

/* ---------- watchlist ---------- */
export type WatchItem = { slug: string; title: string; image: string; addedAt: number };

export async function getWatchlist(user: string): Promise<WatchItem[]> {
  const h = (await db.hgetall(`wl:${user}`)) || {};
  return Object.values(h).map((v) => parse<WatchItem>(v)).sort((a, b) => b.addedAt - a.addedAt);
}
export async function inWatchlist(user: string, slug: string) {
  const h = (await db.hgetall(`wl:${user}`)) || {};
  return slug in h;
}
export async function toggleWatchlist(user: string, item: Omit<WatchItem, "addedAt">) {
  if (await inWatchlist(user, item.slug)) {
    await db.hdel(`wl:${user}`, item.slug);
    return false;
  }
  await db.hset(`wl:${user}`, { [item.slug]: JSON.stringify({ ...item, addedAt: Date.now() }) });
  return true;
}

/* ---------- likes ---------- */
export type AnimeMeta = { slug: string; title: string; image: string };

export async function getLikes(target: string, user?: string) {
  const [count, liked] = await Promise.all([
    db.scard(`likes:${target}`),
    user ? db.sismember(`likes:${target}`, user) : Promise.resolve(false),
  ]);
  return { count, liked: !!liked };
}

/**
 * Likes on an anime page *or* any of its episodes add to `rank:anime`,
 * which powers the "Rekomendasi" section and the heart count on cards.
 */
export async function toggleLike(target: string, user: string, animeSlug?: string, meta?: Omit<AnimeMeta, "slug">) {
  const had = await db.sismember(`likes:${target}`, user);
  if (had) await db.srem(`likes:${target}`, user);
  else await db.sadd(`likes:${target}`, user);
  const slug = target.startsWith("anime:") ? target.slice(6) : animeSlug;
  if (slug) {
    await db.zincrby("rank:anime", had ? -1 : 1, slug);
    if (meta?.title && meta.image && !had) await db.hset("meta:anime", { [slug]: JSON.stringify({ slug, ...meta }) });
  }
  return getLikes(target, user);
}

/** Like counts for many anime slugs in one round trip. */
export async function getAnimeLikeCounts(slugs: string[]): Promise<Record<string, number>> {
  if (!slugs.length) return {};
  const scores = (await db.zmscore("rank:anime", slugs)) || [];
  return Object.fromEntries(slugs.map((s, i) => [s, Math.max(0, Number(scores[i]) || 0)]));
}

/** Top liked anime; `meta` may be missing for some (e.g. liked only via an episode). */
export async function getRecommended(limit = 12): Promise<{ slug: string; likes: number; meta?: AnimeMeta }[]> {
  const flat = await db.zrange("rank:anime", 0, limit - 1, { rev: true, withScores: true });
  const pairs: [string, number][] = [];
  for (let i = 0; i < flat.length; i += 2) if (Number(flat[i + 1]) > 0) pairs.push([String(flat[i]), Number(flat[i + 1])]);
  if (!pairs.length) return [];
  const meta = (await db.hmget("meta:anime", ...pairs.map((p) => p[0]))) || {};
  return pairs.map(([slug, likes]) => ({ slug, likes, meta: meta[slug] ? parse<AnimeMeta>(meta[slug]) : undefined }));
}

export async function saveAnimeMeta(m: AnimeMeta) {
  await db.hset("meta:anime", { [m.slug]: JSON.stringify(m) });
}

/* ---------- comments (with replies + likes) ---------- */
type StoredComment = {
  id: string;
  uid?: string;
  user?: string; // legacy: email
  parentId?: string;
  replyTo?: string; // display name being answered (for "@name")
  name: string;
  image?: string;
  text: string;
  at: number;
};
export type Comment = {
  id: string;
  uid: string;
  parentId?: string;
  replyTo?: string;
  name: string;
  image?: string;
  text: string;
  at: number;
  level: number;
  dev: boolean;
  likes: number;
  liked: boolean;
  replies: Comment[];
};

const MAX_COMMENTS = 500;
const ownerOf = (c: StoredComment) => c.uid || (c.user ? uidOf(c.user) : "anon");

/**
 * Top-level comments (newest first), each with its replies (oldest first). Author name,
 * avatar, level and DEV flag are looked up live; like counts come from one hash and the
 * viewer's own likes from one set, so this is a handful of Redis calls regardless of size.
 */
export async function getComments(target: string, viewerUid?: string): Promise<Comment[]> {
  const [rawList, counts, mine] = await Promise.all([
    db.lrange(`cm:${target}`, 0, MAX_COMMENTS - 1),
    db.hgetall(`cml:${target}`),
    viewerUid ? db.smembers(`cmu:${target}:${viewerUid}`) : Promise.resolve([] as string[]),
  ]);
  const raw = rawList.map((v) => parse<StoredComment>(v));
  const profiles = await getProfiles(raw.map(ownerOf));
  const liked = new Set(mine);

  const all = raw.map((c): Comment => {
    const uid = ownerOf(c);
    const p = profiles[uid];
    return {
      id: c.id,
      uid,
      parentId: c.parentId,
      replyTo: c.replyTo,
      text: c.text,
      at: c.at,
      name: p?.name && p.name !== "User" ? p.name : c.name,
      image: p?.image || c.image,
      level: p?.level || 1,
      dev: !!p?.dev,
      likes: Math.max(0, Number(counts?.[c.id] || 0)),
      liked: liked.has(c.id),
      replies: [],
    };
  });
  const byId = new Map(all.map((c) => [c.id, c]));
  const top: Comment[] = [];
  for (const c of all) {
    const parent = c.parentId ? byId.get(c.parentId) : undefined;
    if (parent) parent.replies.push(c);
    else if (!c.parentId) top.push(c);
  }
  for (const c of top) c.replies.sort((a, b) => a.at - b.at);
  return top;
}

export async function addComment(
  email: string,
  target: string,
  text: string,
  fallback: { name?: string | null; image?: string | null },
  parentId?: string,
) {
  const uid = uidOf(email);
  let parent: StoredComment | undefined;
  let replyTo: string | undefined;
  if (parentId) {
    const raw = (await db.lrange(`cm:${target}`, 0, MAX_COMMENTS - 1)).map((v) => parse<StoredComment>(v));
    const hit = raw.find((c) => c.id === parentId);
    if (!hit) throw new Error("parent not found");
    // replies are one level deep: answering a reply attaches to its top-level comment
    parent = hit.parentId ? raw.find((c) => c.id === hit.parentId) || hit : hit;
    const who = (await getProfiles([ownerOf(hit)]))[ownerOf(hit)];
    replyTo = who?.name && who.name !== "User" ? who.name : hit.name;
  }
  const stored: StoredComment = {
    id: crypto.randomUUID(),
    uid,
    parentId: parent?.id,
    replyTo: parent ? replyTo : undefined,
    name: fallback.name || "User",
    image: fallback.image || undefined,
    text,
    at: Date.now(),
  };
  await db.lpush(`cm:${target}`, JSON.stringify(stored));
  await db.hincrby(`u:${uid}`, "comments", 1);
  const p = await getProfile(email, fallback);
  return {
    id: stored.id, uid, parentId: stored.parentId, replyTo: stored.replyTo, text, at: stored.at,
    name: p.name, image: p.image, level: p.level, dev: p.dev, likes: 0, liked: false, replies: [],
  } satisfies Comment;
}

export async function toggleCommentLike(target: string, commentId: string, email: string) {
  const uid = uidOf(email);
  const mineKey = `cmu:${target}:${uid}`;
  const had = await db.sismember(mineKey, commentId);
  if (had) await db.srem(mineKey, commentId);
  else await db.sadd(mineKey, commentId);
  const likes = await db.hincrby(`cml:${target}`, commentId, had ? -1 : 1);
  return { likes: Math.max(0, likes), liked: !had };
}

/**
 * Deletes a comment if the requester wrote it or is a DEV (moderation).
 * Deleting a top-level comment removes its replies too.
 */
export async function deleteComment(target: string, id: string, email: string) {
  const uid = uidOf(email);
  const rawList = await db.lrange(`cm:${target}`, 0, MAX_COMMENTS - 1);
  const items = rawList.map((v) => ({ v, c: parse<StoredComment>(v) }));
  const hit = items.find((x) => x.c.id === id);
  if (!hit || (ownerOf(hit.c) !== uid && !DEV_UIDS.has(uid))) return false;
  const doomed = [hit, ...items.filter((x) => x.c.parentId === id)];
  for (const x of doomed) {
    await db.lrem(`cm:${target}`, 1, typeof x.v === "string" ? x.v : JSON.stringify(x.v));
    await db.hdel(`cml:${target}`, x.c.id);
  }
  return true;
}
