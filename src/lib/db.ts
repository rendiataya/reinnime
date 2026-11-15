import "server-only";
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
  hset(k: string, f: string, v: string): Promise<unknown>;
  hdel(k: string, f: string): Promise<unknown>;
  hgetall(k: string): Promise<Record<string, unknown> | null>;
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
    async hset(k, f, v) { hash(k).set(f, v); },
    async hdel(k, f) { hash(k).delete(f); },
    async hgetall(k) { return Object.fromEntries(hash(k)); },
    async lpush(k, v) { list(k).unshift(v); },
    async lrange(k, a, b) { return list(k).slice(a, b < 0 ? undefined : b + 1); },
    async lrem(k, _c, v) { const l = list(k); const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); },
    async zincrby(k, n, mem) { const h = hash(k); h.set(mem, String(Number(h.get(mem) || 0) + n)); },
    async zrange(k, a, b, _o) {
      const sorted = [...hash(k)].map(([m, s]) => [m, Number(s)] as const).filter(([, s]) => s > 0).sort((x, y) => y[1] - x[1]);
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

const parse = <T>(v: unknown): T => (typeof v === "string" ? JSON.parse(v) : v) as T;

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
  await db.hset(`wl:${user}`, item.slug, JSON.stringify({ ...item, addedAt: Date.now() }));
  return true;
}

/* ---------- likes ---------- */
export async function getLikes(target: string, user?: string) {
  const [count, liked] = await Promise.all([
    db.scard(`likes:${target}`),
    user ? db.sismember(`likes:${target}`, user) : Promise.resolve(false),
  ]);
  return { count, liked: !!liked };
}
export type AnimeMeta = { slug: string; title: string; image: string };

/** Anime likes also feed the `rank:anime` sorted set used for the "Rekomendasi" section. */
export async function toggleLike(target: string, user: string, meta?: AnimeMeta) {
  const had = await db.sismember(`likes:${target}`, user);
  if (had) await db.srem(`likes:${target}`, user);
  else await db.sadd(`likes:${target}`, user);
  if (target.startsWith("anime:")) {
    const slug = target.slice(6);
    await db.zincrby("rank:anime", had ? -1 : 1, slug);
    if (meta && !had) await db.hset("meta:anime", slug, JSON.stringify(meta));
  }
  return getLikes(target, user);
}

/** Like counts for many anime slugs in one round trip. */
export async function getAnimeLikeCounts(slugs: string[]): Promise<Record<string, number>> {
  if (!slugs.length) return {};
  const scores = (await db.zmscore("rank:anime", slugs)) || [];
  return Object.fromEntries(slugs.map((s, i) => [s, Math.max(0, Number(scores[i]) || 0)]));
}

export async function getRecommended(limit = 12): Promise<(AnimeMeta & { likes: number })[]> {
  const flat = await db.zrange("rank:anime", 0, limit * 2, { rev: true, withScores: true });
  const pairs: [string, number][] = [];
  for (let i = 0; i < flat.length; i += 2) if (Number(flat[i + 1]) > 0) pairs.push([String(flat[i]), Number(flat[i + 1])]);
  if (!pairs.length) return [];
  const meta = (await db.hmget("meta:anime", ...pairs.map((p) => p[0]))) || {};
  return pairs
    .map(([slug, likes]) => (meta[slug] ? { ...parse<AnimeMeta>(meta[slug]), likes } : null))
    .filter((x): x is AnimeMeta & { likes: number } => !!x)
    .slice(0, limit);
}

/* ---------- comments ---------- */
export type Comment = { id: string; user: string; name: string; image?: string; text: string; at: number };

export async function getComments(target: string): Promise<Comment[]> {
  const raw = await db.lrange(`cm:${target}`, 0, 199);
  return raw.map((v) => parse<Comment>(v));
}
export async function addComment(target: string, c: Omit<Comment, "id" | "at">) {
  const comment: Comment = { ...c, id: crypto.randomUUID(), at: Date.now() };
  await db.lpush(`cm:${target}`, JSON.stringify(comment));
  return comment;
}
export async function deleteComment(target: string, id: string, user: string) {
  const raw = await db.lrange(`cm:${target}`, 0, 199);
  for (const v of raw) {
    const c = parse<Comment>(v);
    if (c.id === id && c.user === user) {
      await db.lrem(`cm:${target}`, 1, typeof v === "string" ? v : JSON.stringify(v));
      return true;
    }
  }
  return false;
}
