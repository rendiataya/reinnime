import "server-only";
import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { can } from "@/lib/perms";
import { DEFAULT_DEV_TAG, DEV_TAG_ID } from "@/lib/devtag";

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
  del(k: string): Promise<unknown>;
};

function memory(): Store {
  const g = globalThis as unknown as { __mem?: Map<string, unknown> };
  const m = (g.__mem ??= new Map());
  const set = (k: string) => (m.get(k) as Set<string>) ?? (m.set(k, new Set()), m.get(k) as Set<string>);
  const hash = (k: string) => (m.get(k) as Map<string, string>) ?? (m.set(k, new Map()), m.get(k) as Map<string, string>);
  const list = (k: string) => (m.get(k) as string[]) ?? (m.set(k, []), m.get(k) as string[]);
  return {
    async sadd(k, v) { const s = set(k); if (s.has(v)) return 0; s.add(v); return 1; },
    async srem(k, v) { return set(k).delete(v) ? 1 : 0; },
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
    async del(k) { m.delete(k); },
  };
}

// Vercel's Upstash integration names them KV_REST_API_*; a manual Upstash setup uses UPSTASH_REDIS_REST_*.
const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const db: Store =
  redisUrl && redisToken ? (new Redis({ url: redisUrl, token: redisToken }) as unknown as Store) : memory();

/* ---------- live-update version ---------- */
/**
 * A global counter bumped whenever shared, visible data changes (comments, likes,
 * profiles, moderation, catalog, announcements). Clients poll it cheaply and only
 * re-render when it moves.
 */
export async function bumpVersion() {
  await db.hincrby("site", "ver", 1).catch(() => {});
}
export async function getVersion() {
  const h = await db.hgetall("site");
  return Number(h?.ver || 0);
}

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

export type Role = "dev" | "admin" | "user";

export type Profile = {
  uid: string;
  name: string;
  image?: string;
  watchSec: number;
  comments: number;
  xp: number;
  level: number;
  role: Role;
  dev: boolean;
  tags: string[]; // tag ids this user owns
  tag?: string; // the ONE tag shown next to the name (chosen by the user)
  banners: string[]; // banner ids this user owns
  banner?: string; // active banner id
  mutedUntil: number; // epoch ms, 0 = not muted
  blocked: boolean;
  createdAt: number;
  lastSeen: number;
  streak: number; // days in a row with watch time (0 = broken)
  streakToday: boolean; // already watched today (WIB)
  streakBest: number;
};

const ids = (v: unknown): string[] => {
  const x = typeof v === "string" ? (() => { try { return JSON.parse(v); } catch { return []; } })() : v;
  return Array.isArray(x) ? x.map(String) : [];
};

function toProfile(uid: string, h: Record<string, unknown> | null, fallback?: { name?: string | null; image?: string | null }): Profile {
  const watchSec = Number(h?.watchSec || 0);
  const comments = Number(h?.comments || 0);
  const xp = Math.floor(watchSec / SECONDS_PER_XP) + comments * XP_PER_COMMENT;
  const stored = String(h?.role || "");
  const role: Role = DEV_UIDS.has(uid) ? "dev" : stored === "dev" || stored === "admin" ? stored : "user";
  const banners = ids(h?.banners);
  const banner = h?.banner && banners.includes(String(h.banner)) ? String(h.banner) : undefined;
  const tags = ids(h?.tags);
  // shown tag: the user's choice if they still own it; "none" = explicitly hidden;
  // otherwise default to the first tag they own
  const tag = h?.tag === "none" ? undefined : h?.tag && tags.includes(String(h.tag)) ? String(h.tag) : tags[0];
  return {
    uid,
    name: String(h?.name || h?.gname || fallback?.name || "User"),
    image: (h?.image as string) || (h?.gimage as string) || fallback?.image || undefined,
    watchSec,
    comments,
    xp,
    level: levelInfo(xp).level,
    role,
    dev: role === "dev",
    tags,
    tag,
    banners,
    banner,
    mutedUntil: Number(h?.mutedUntil || 0),
    blocked: h?.blocked === true || h?.blocked === "1" || h?.blocked === 1,
    createdAt: Number(h?.createdAt || 0),
    lastSeen: Number(h?.lastSeen || 0),
    ...streakOf(h),
    streakBest: Number(h?.streakBest || 0),
  };
}

/* ---------- watch streak (days in a row with real watch time, WIB calendar) ---------- */
/** "2026-11-21" for a timestamp, in WIB (UTC+7). */
export const wibDay = (ts = Date.now()) => new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);
const dayBefore = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 86400e3).toISOString().slice(0, 10);

/** Live streak from the stored counter: still alive if the last watch day is today or yesterday. */
export function streakOf(h: Record<string, unknown> | null) {
  const n = Number(h?.streak || 0);
  const last = String(h?.streakDay || "");
  const today = wibDay();
  if (!n || !last) return { streak: 0, streakToday: false };
  if (last === today) return { streak: n, streakToday: true };
  if (last === dayBefore(today)) return { streak: n, streakToday: false };
  return { streak: 0, streakToday: false };
}

/**
 * One-time backfill for accounts that watched before streaks existed: rebuild the
 * run of consecutive days from the watch history timestamps (+ the last heartbeat).
 */
async function ensureStreak(uid: string, h: Record<string, unknown> | null) {
  if (!h || h.streakInit) return h;
  const hist = (await db.hgetall(`hist:${uid}`)) || {};
  const days = new Set(Object.values(hist).map((v) => wibDay(parse<HistEntry>(v).updatedAt || 0)));
  if (Number(h.lastBeat || 0) && Number(h.watchSec || 0) > 0) days.add(wibDay(Number(h.lastBeat)));
  const sorted = [...days].filter((d) => d > "2000").sort().reverse();
  let streak = 0;
  let day = sorted[0];
  const best = { n: 0, cur: 0, prev: "" };
  for (const d of [...sorted].reverse()) {
    best.cur = best.prev && dayBefore(d) === best.prev ? best.cur + 1 : 1;
    best.n = Math.max(best.n, best.cur);
    best.prev = d;
  }
  if (day) {
    streak = 1;
    while (days.has(dayBefore(day))) { streak++; day = dayBefore(day); }
  }
  const patch = { streakInit: 1, streak, streakDay: sorted[0] || "", streakBest: Math.max(best.n, Number(h.streakBest || 0)) };
  await db.hset(`u:${uid}`, patch);
  return { ...h, ...patch };
}

/** Count today as a watch day (called when real watch time is credited). */
async function markWatchDay(uid: string, h: Record<string, unknown>) {
  const today = wibDay();
  const last = String(h.streakDay || "");
  if (last === today) return h;
  const streak = last === dayBefore(today) ? Number(h.streak || 0) + 1 : 1;
  const patch = { streak, streakDay: today, streakBest: Math.max(streak, Number(h.streakBest || 0)), streakInit: 1 };
  await db.hset(`u:${uid}`, patch);
  return { ...h, ...patch };
}

export const isMuted = (p: Pick<Profile, "mutedUntil">) => p.mutedUntil > Date.now();
export const isProtected = (uid: string) => DEV_UIDS.has(uid);

/**
 * Registers the account in the `users` set and records its Google name/avatar and last
 * visit. Throttled to one write per 5 minutes per user.
 */
export async function touchUser(email: string, google: { name?: string | null; image?: string | null }, h: Record<string, unknown> | null) {
  const uid = uidOf(email);
  const now = Date.now();
  if (h && now - Number(h.lastSeen || 0) < 5 * 60_000) return;
  const patch: Record<string, string | number> = { email, lastSeen: now };
  if (google.name) patch.gname = google.name;
  if (google.image) patch.gimage = google.image;
  if (!h?.createdAt) patch.createdAt = now;
  await Promise.all([db.hset(`u:${uid}`, patch), db.sadd("users", uid)]);
  // hand out any "log in during this period" rewards
  return (await applyAutoRules(uid, toProfile(uid, h))) > 0;
}

/** Current user's profile (one read) + register/refresh them in the user list. */
export async function loadMe(email: string, google: { name?: string | null; image?: string | null }) {
  const uid = uidOf(email);
  const h = await ensureStreak(uid, await db.hgetall(`u:${uid}`)).catch(() => null) ?? await db.hgetall(`u:${uid}`);
  const granted = await touchUser(email, google, h).catch(() => false);
  // re-read so freshly granted items show up on this very request
  return toProfile(uid, granted ? await db.hgetall(`u:${uid}`) : h, google);
}

/** Runs on every sign-in (not throttled), so a login inside a reward window always counts. */
export async function onSignIn(email: string) {
  const uid = uidOf(email);
  const h = await db.hgetall(`u:${uid}`);
  await db.sadd("users", uid);
  if (!h?.createdAt) await db.hset(`u:${uid}`, { createdAt: Date.now(), email });
  await applyAutoRules(uid, toProfile(uid, h));
}

/** Full user rows for the dashboard (includes email — never send this to normal users). */
export async function listUsers() {
  const uids = await db.smembers("users");
  const rows = await Promise.all(uids.map((u) => db.hgetall(`u:${u}`)));
  return uids
    .map((u, i) => ({ ...toProfile(u, rows[i]), email: String(rows[i]?.email || "") }))
    .sort((a, b) => b.lastSeen - a.lastSeen);
}

export async function getProfileByUid(uid: string) {
  const h = await db.hgetall(`u:${uid}`);
  return h ? toProfile(uid, await ensureStreak(uid, h).catch(() => h)) : null;
}

/* ---------- moderation ---------- */
export async function setMute(uid: string, minutes: number) {
  if (minutes <= 0) await db.hdel(`u:${uid}`, "mutedUntil");
  else await db.hset(`u:${uid}`, { mutedUntil: Date.now() + minutes * 60_000 });
}
export async function setBlocked(uid: string, blocked: boolean) {
  if (blocked) await db.hset(`u:${uid}`, { blocked: "1" });
  else await db.hdel(`u:${uid}`, "blocked");
}
export async function setRole(uid: string, role: Role) {
  if (role === "user") await db.hdel(`u:${uid}`, "role");
  else await db.hset(`u:${uid}`, { role });
}
export async function isBlockedEmail(email: string) {
  const h = await db.hgetall(`u:${uidOf(email)}`);
  return !!h && toProfile(uidOf(email), h).blocked;
}

/* ---------- user items (tags & banners) ---------- */
async function editList(uid: string, field: "tags" | "banners", fn: (l: string[]) => string[]) {
  const h = await db.hgetall(`u:${uid}`);
  const next = [...new Set(fn(ids(h?.[field])))];
  await db.hset(`u:${uid}`, { [field]: JSON.stringify(next) });
  return next;
}
export const giveTag = (uid: string, tagId: string) => editList(uid, "tags", (l) => [...l, tagId]);
export const takeTag = (uid: string, tagId: string) => editList(uid, "tags", (l) => l.filter((x) => x !== tagId));
export const giveBanner = (uid: string, id: string) => editList(uid, "banners", (l) => [...l, id]);
export async function takeBanner(uid: string, id: string) {
  await editList(uid, "banners", (l) => l.filter((x) => x !== id));
  const h = await db.hgetall(`u:${uid}`);
  if (h?.banner === id) await db.hdel(`u:${uid}`, "banner");
}
/** Pick which owned tag is displayed (null = show no tag). */
export async function setActiveTag(uid: string, id: string | null) {
  if (!id) return db.hset(`u:${uid}`, { tag: "none" });
  const p = await getProfileByUid(uid);
  if (!p?.tags.includes(id)) throw new Error("not owned");
  await db.hset(`u:${uid}`, { tag: id });
}

export async function setActiveBanner(uid: string, id: string | null) {
  if (!id) return db.hdel(`u:${uid}`, "banner");
  const p = await getProfileByUid(uid);
  if (!p?.banners.includes(id)) throw new Error("not owned");
  await db.hset(`u:${uid}`, { banner: id });
}

/* ---------- catalog: custom tags & banners (created in the dashboard) ---------- */
export type TagStyle = "solid" | "gradient" | "outline" | "glow" | "shine";
export type Tag = {
  id: string;
  label: string;
  color: string; // text color
  bg: string;
  bg2?: string; // second color for gradient/shine
  style: TagStyle;
  icon?: string; // key from TAG_ICONS
  system?: boolean; // built-in (DEV): editable look, but not deletable or assignable from the UI
};
export type Banner = {
  id: string;
  name: string;
  kind: "gradient" | "image";
  colors: string[]; // 2–3 colors for gradient
  angle: number;
  image?: string; // data URL for image banners
  dim: number; // 0–0.8 dark overlay so text stays readable
};

export async function getCatalog() {
  const [t, b] = await Promise.all([db.hgetall("tags"), db.hgetall("banners")]);
  const tags: Record<string, Tag> = {};
  const banners: Record<string, Banner> = {};
  for (const [k, v] of Object.entries(t || {})) tags[k] = parse<Tag>(v);
  for (const [k, v] of Object.entries(b || {})) banners[k] = parse<Banner>(v);
  // the DEV tag always exists; stored copy only overrides its look/label
  tags[DEV_TAG_ID] = { ...DEFAULT_DEV_TAG, ...(tags[DEV_TAG_ID] || {}), id: DEV_TAG_ID, system: true };
  return { tags, banners };
}
export async function saveTag(t: Tag) { await db.hset("tags", { [t.id]: JSON.stringify(t) }); }
export async function deleteTag(id: string) {
  if (id === DEV_TAG_ID) throw new Error("system tag");
  await db.hdel("tags", id);
  for (const u of await listUsers()) if (u.tags.includes(id)) await takeTag(u.uid, id);
}
export async function saveBanner(b: Banner) { await db.hset("banners", { [b.id]: JSON.stringify(b) }); }
export async function deleteBanner(id: string) {
  await db.hdel("banners", id);
  for (const u of await listUsers()) if (u.banners.includes(id)) await takeBanner(u.uid, id);
}

/* ---------- announcements (shown at the top of the home page) ---------- */
export type AnnTone = "brand" | "info" | "success" | "warning" | "danger" | "promo";
export type Announcement = {
  id: string;
  title: string;
  body: string;
  image?: string; // data URL
  imageOnly: boolean; // render the image as a full-width banner, text hidden
  linkUrl?: string;
  linkText?: string;
  tone: AnnTone;
  startAt: number; // 0 = immediately
  endAt: number; // 0 = never
  enabled: boolean;
  dismissible: boolean;
  createdAt: number;
  gift?: GiftSpec & { rev: number }; // total 0 = unlimited; rev changes when the gift is reconfigured
};

export async function listAnnouncements(): Promise<Announcement[]> {
  const h = (await db.hgetall("ann")) || {};
  return Object.values(h).map((v) => parse<Announcement>(v)).sort((a, b) => b.createdAt - a.createdAt);
}
export const annStatus = (a: Announcement, now = Date.now()) =>
  !a.enabled ? "off" : a.startAt && now < a.startAt ? "scheduled" : a.endAt && now > a.endAt ? "ended" : "live";
export async function getActiveAnnouncements() {
  return (await listAnnouncements()).filter((a) => annStatus(a) === "live");
}
export async function saveAnnouncement(a: Announcement) { await db.hset("ann", { [a.id]: JSON.stringify(a) }); }
export async function deleteAnnouncement(id: string) { await db.hdel("ann", id); }

/* ---------- auto rewards: "everyone who logs in during this period gets X" ---------- */
export type AutoRule = {
  id: string;
  name: string;
  kind: "tag" | "banner";
  itemId: string;
  startAt: number;
  endAt: number; // 0 = no end
  enabled: boolean;
  createdAt: number;
};

export async function listRules(): Promise<(AutoRule & { granted: number })[]> {
  const h = (await db.hgetall("rules")) || {};
  const rules = Object.values(h).map((v) => parse<AutoRule>(v)).sort((a, b) => b.createdAt - a.createdAt);
  const counts = await Promise.all(rules.map((r) => db.scard(`ruleg:${r.id}`)));
  return rules.map((r, i) => ({ ...r, granted: counts[i] }));
}
export const ruleActive = (r: AutoRule, now = Date.now()) =>
  r.enabled && now >= r.startAt && (!r.endAt || now <= r.endAt);
export async function saveRule(r: AutoRule) { await db.hset("rules", { [r.id]: JSON.stringify(r) }); }
export async function deleteRule(id: string) { await db.hdel("rules", id); }

async function grantFromRule(r: AutoRule, uid: string, p: Profile) {
  if (r.kind === "tag" ? p.tags.includes(r.itemId) : p.banners.includes(r.itemId)) return false;
  // each rule rewards an account at most once, even if the item was later removed
  if (!Number(await db.sadd(`ruleg:${r.id}`, uid))) return false;
  if (r.kind === "tag") await giveTag(uid, r.itemId);
  else await giveBanner(uid, r.itemId);
  return true;
}

/** Apply every currently-active rule to one user. Returns how many items were granted. */
export async function applyAutoRules(uid: string, p: Profile) {
  if (p.blocked) return 0;
  const h = (await db.hgetall("rules")) || {};
  const active = Object.values(h).map((v) => parse<AutoRule>(v)).filter((r) => ruleActive(r));
  let n = 0;
  for (const r of active) if (await grantFromRule(r, uid, p)) n++;
  if (n) await bumpVersion();
  return n;
}

/** Retroactively apply a rule to accounts whose last visit falls inside its period. */
export async function applyRuleToPast(ruleId: string) {
  const raw = await db.hgetall("rules");
  const r = raw?.[ruleId] ? parse<AutoRule>(raw[ruleId]) : null;
  if (!r) return 0;
  const end = r.endAt || Date.now();
  let n = 0;
  for (const u of await listUsers()) {
    if (u.blocked || u.lastSeen < r.startAt || u.lastSeen > end) continue;
    if (await grantFromRule(r, u.uid, u)) n++;
  }
  return n;
}

/** Totals for the dashboard overview. */
export async function siteStats() {
  const users = await listUsers();
  const now = Date.now();
  return {
    users: users.length,
    active24h: users.filter((u) => now - u.lastSeen < 86_400_000).length,
    comments: users.reduce((n, u) => n + u.comments, 0),
    watchHours: Math.round(users.reduce((n, u) => n + u.watchSec, 0) / 360) / 10,
    muted: users.filter(isMuted).length,
    blocked: users.filter((u) => u.blocked).length,
  };
}

export async function getProfile(email: string, fallback?: { name?: string | null; image?: string | null }) {
  const uid = uidOf(email);
  return toProfile(uid, await db.hgetall(`u:${uid}`), fallback);
}

export async function getProfiles(uids: string[]): Promise<Record<string, Profile>> {
  const unique = [...new Set(uids)];
  const rows = await Promise.all(unique.map(async (u) => {
    const h = await db.hgetall(`u:${u}`);
    return ensureStreak(u, h).catch(() => h);
  }));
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
  if (!last || gap < 45) return { profile: toProfile(uid, h), credit: 0 };
  const credit = Math.min(Math.round(gap), 75);
  if (gap > 150) return { profile: toProfile(uid, h), credit: 0 }; // tab was idle / closed — don't credit the gap
  await db.hincrby(key, "watchSec", credit);
  const before = toProfile(uid, h);
  const h2 = await markWatchDay(uid, (await ensureStreak(uid, h).catch(() => h)) || h);
  const after = toProfile(uid, { ...h2, watchSec: Number(h.watchSec || 0) + credit });
  if (after.streak !== before.streak) await bumpVersion(); // streak shows on home / comments
  if (after.level > before.level) await bumpVersion(); // level-up shows next to the name
  return { profile: after, credit };
}

/* ---------- watch history & per-episode progress ---------- */
/**
 * The video plays inside a third-party iframe, so its playback position can't be read.
 * Progress = seconds the episode page was actually open & visible (credited per heartbeat,
 * same anti-cheat rules as XP). An episode counts as "selesai" at ≥ 80% of ~24 minutes.
 */
export const EP_SECONDS = 24 * 60;
export const DONE_RATIO = 0.8;
const MAX_HISTORY = 100;

export type HistEntry = {
  animeSlug: string;
  animeTitle: string;
  image: string;
  lastEp: { slug: string; number: string; title: string };
  updatedAt: number;
};
export type HistView = HistEntry & {
  episodes: { slug: string; sec: number }[]; // every episode with recorded time
  started: number;
  completed: number;
  totalSec: number;
  lastSec: number; // seconds on the last-watched episode
};

export async function recordWatch(
  uid: string,
  info: { animeSlug: string; animeTitle: string; image: string; epSlug: string; epNumber: string; epTitle: string },
  credit: number,
) {
  if (credit > 0) await db.hincrby(`prog:${uid}:${info.animeSlug}`, info.epSlug, credit);
  else await db.hincrby(`prog:${uid}:${info.animeSlug}`, info.epSlug, 0); // register the visit
  const entry: HistEntry = {
    animeSlug: info.animeSlug,
    animeTitle: info.animeTitle,
    image: info.image,
    lastEp: { slug: info.epSlug, number: info.epNumber, title: info.epTitle },
    updatedAt: Date.now(),
  };
  await db.hset(`hist:${uid}`, { [info.animeSlug]: JSON.stringify(entry) });
  // keep the list bounded: drop the oldest series beyond MAX_HISTORY
  const all = (await db.hgetall(`hist:${uid}`)) || {};
  const keys = Object.keys(all);
  if (keys.length > MAX_HISTORY) {
    const old = Object.values(all).map((v) => parse<HistEntry>(v)).sort((a, b) => a.updatedAt - b.updatedAt).slice(0, keys.length - MAX_HISTORY);
    for (const o of old) { await db.hdel(`hist:${uid}`, o.animeSlug); await db.del(`prog:${uid}:${o.animeSlug}`); }
  }
}

/** One series' history entry (last episode watched), without loading progress for all series. */
export async function getHistoryEntry(uid: string, animeSlug: string): Promise<HistEntry | null> {
  const h = await db.hmget(`hist:${uid}`, animeSlug);
  const v = h?.[animeSlug];
  return v ? parse<HistEntry>(v) : null;
}

/** Seconds watched per episode slug for one series. */
export async function getAnimeProgress(uid: string, animeSlug: string): Promise<Record<string, number>> {
  const h = (await db.hgetall(`prog:${uid}:${animeSlug}`)) || {};
  return Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Number(v) || 0]));
}

export async function getHistory(uid: string, limit = MAX_HISTORY): Promise<HistView[]> {
  const h = (await db.hgetall(`hist:${uid}`)) || {};
  const list = Object.values(h).map((v) => parse<HistEntry>(v)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
  const progs = await Promise.all(list.map((e) => getAnimeProgress(uid, e.animeSlug)));
  return list.map((e, i) => {
    const p = progs[i];
    const episodes = Object.entries(p).map(([slug, sec]) => ({ slug, sec }));
    return {
      ...e,
      episodes,
      started: episodes.length,
      completed: episodes.filter((x) => x.sec >= EP_SECONDS * DONE_RATIO).length,
      totalSec: episodes.reduce((n, x) => n + x.sec, 0),
      lastSec: p[e.lastEp.slug] || 0,
    };
  });
}

export async function deleteHistory(uid: string, animeSlug: string) {
  await db.hdel(`hist:${uid}`, animeSlug);
  await db.del(`prog:${uid}:${animeSlug}`);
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

/* ---------- favorites (public, shown on the user's profile) ---------- */
export type FavItem = { slug: string; title: string; image: string; addedAt: number };
export const MAX_FAVORITES = 60;

export async function getFavorites(uid: string): Promise<FavItem[]> {
  const h = (await db.hgetall(`fav:${uid}`)) || {};
  return Object.values(h).map((v) => parse<FavItem>(v)).sort((a, b) => b.addedAt - a.addedAt);
}
export async function isFavorite(uid: string, slug: string) {
  const h = (await db.hgetall(`fav:${uid}`)) || {};
  return slug in h;
}
/** Toggle; returns the new state, or "full" when the limit is reached. */
export async function toggleFavorite(uid: string, item: Omit<FavItem, "addedAt">): Promise<boolean | "full"> {
  const h = (await db.hgetall(`fav:${uid}`)) || {};
  if (item.slug in h) {
    await db.hdel(`fav:${uid}`, item.slug);
    return false;
  }
  if (Object.keys(h).length >= MAX_FAVORITES) return "full";
  await db.hset(`fav:${uid}`, { [item.slug]: JSON.stringify({ ...item, addedAt: Date.now() }) });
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
export type GiftSpec = { kind: "banner" | "tag"; itemId: string; total: number };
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
  gift?: GiftSpec;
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
  streak: number;
  dev: boolean;
  tags: string[];
  banner?: string;
  mutedUntil: number;
  blocked: boolean;
  likes: number;
  liked: boolean;
  gift?: GiftSpec & { remaining: number; claimed: boolean };
  replies: Comment[];
};

const MAX_COMMENTS = 500;
const ownerOf = (c: StoredComment) => c.uid || (c.user ? uidOf(c.user) : "anon");

function view(c: StoredComment, p: Profile | undefined, extra: Pick<Comment, "likes" | "liked" | "gift">): Comment {
  return {
    id: c.id,
    uid: ownerOf(c),
    parentId: c.parentId,
    replyTo: c.replyTo,
    text: c.text,
    at: c.at,
    name: p?.name && p.name !== "User" ? p.name : c.name,
    image: p?.image || c.image,
    level: p?.level || 1,
    streak: p?.streak || 0,
    dev: !!p?.dev,
    tags: p?.tag ? [p.tag] : [], // only the one tag the author chose to show
    banner: p?.banner,
    mutedUntil: p?.mutedUntil || 0,
    blocked: !!p?.blocked,
    replies: [],
    ...extra,
  };
}

/**
 * Top-level comments (newest first), each with its replies (oldest first). Author name,
 * avatar, level, tags, banner and moderation state are looked up live; like counts come
 * from one hash and the viewer's own likes from one set.
 */
export async function getComments(target: string, viewerUid?: string): Promise<Comment[]> {
  const [rawList, counts, mine] = await Promise.all([
    db.lrange(`cm:${target}`, 0, MAX_COMMENTS - 1),
    db.hgetall(`cml:${target}`),
    viewerUid ? db.smembers(`cmu:${target}:${viewerUid}`) : Promise.resolve([] as string[]),
  ]);
  const raw = rawList.map((v) => parse<StoredComment>(v));
  const gifted = raw.filter((c) => c.gift);
  const [profiles, giftState] = await Promise.all([
    getProfiles(raw.map(ownerOf)),
    Promise.all(
      gifted.map(async (c) => {
        const [h, claimed] = await Promise.all([
          db.hgetall(`gift:${c.id}`),
          viewerUid ? db.sismember(`giftc:${c.id}`, viewerUid) : Promise.resolve(false),
        ]);
        return [c.id, { remaining: Math.max(0, Number(h?.remaining ?? 0)), claimed: !!claimed }] as const;
      }),
    ),
  ]);
  const gifts = new Map(giftState);
  const liked = new Set(mine);

  const all = raw.map((c) =>
    view(c, profiles[ownerOf(c)], {
      likes: Math.max(0, Number(counts?.[c.id] || 0)),
      liked: liked.has(c.id),
      gift: c.gift ? { ...c.gift, ...(gifts.get(c.id) || { remaining: 0, claimed: false }) } : undefined,
    }),
  );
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
  gift?: GiftSpec,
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
    gift,
  };
  if (gift) await db.hset(`gift:${stored.id}`, { remaining: gift.total, target });
  await db.lpush(`cm:${target}`, JSON.stringify(stored));
  await db.hincrby(`u:${uid}`, "comments", 1);
  const p = await getProfile(email, fallback);
  return view(stored, p, {
    likes: 0,
    liked: false,
    gift: gift ? { ...gift, remaining: gift.total, claimed: false } : undefined,
  });
}

/**
 * Claim a gift attached to a comment. One claim per account (enforced with SADD's return
 * value), and the remaining count is decremented atomically; over-claims are rolled back.
 */
export async function claimGift(target: string, commentId: string, email: string) {
  const uid = uidOf(email);
  const raw = (await db.lrange(`cm:${target}`, 0, MAX_COMMENTS - 1)).map((v) => parse<StoredComment>(v));
  const c = raw.find((x) => x.id === commentId);
  if (!c?.gift) return { ok: false as const, error: "Hadiah tidak ditemukan." };
  if (ownerOf(c) === uid) return { ok: false as const, error: "Kamu tidak bisa klaim hadiahmu sendiri." };
  return claimFromPool(commentId, c.gift, email);
}

/**
 * Shared claim logic for any gift pool (comment or announcement). One claim per account
 * (enforced with SADD's return value); limited pools decrement atomically and roll back
 * over-claims. total = 0 means unlimited.
 */
async function claimFromPool(poolId: string, gift: GiftSpec, email: string) {
  const uid = uidOf(email);
  const p = await getProfile(email);
  if (gift.kind === "banner" && p.banners.includes(gift.itemId))
    return { ok: false as const, error: "Kamu sudah punya banner ini." };
  if (gift.kind === "tag" && p.tags.includes(gift.itemId))
    return { ok: false as const, error: "Kamu sudah punya tag ini." };

  const added = Number(await db.sadd(`giftc:${poolId}`, uid));
  if (!added) return { ok: false as const, error: "Kamu sudah klaim hadiah ini." };
  let left = -1;
  if (gift.total > 0) {
    left = await db.hincrby(`gift:${poolId}`, "remaining", -1);
    if (left < 0) {
      await Promise.all([db.hincrby(`gift:${poolId}`, "remaining", 1), db.srem(`giftc:${poolId}`, uid)]);
      return { ok: false as const, error: "Hadiah sudah habis." };
    }
  }
  if (gift.kind === "banner") await giveBanner(uid, gift.itemId);
  else await giveTag(uid, gift.itemId);
  await bumpVersion();
  return { ok: true as const, remaining: left };
}

/* ---------- announcement gifts ---------- */
/** Each (re)configured gift gets a fresh pool id, so changing it resets stock and claims. */
const annPool = (a: Announcement) => (a.gift ? `ann:${a.id}:${a.gift.rev}` : "");

export async function initAnnouncementGift(a: Announcement) {
  if (a.gift && a.gift.total > 0) await db.hset(`gift:${annPool(a)}`, { remaining: a.gift.total });
}

/** Live gift state for the viewer: remaining stock and whether they already claimed. */
export async function annGiftState(list: Announcement[], viewerUid?: string) {
  const out: Record<string, { remaining: number; claimed: boolean; claims: number }> = {};
  await Promise.all(
    list.filter((a) => a.gift).map(async (a) => {
      const pool = annPool(a);
      const [h, claimed, claims] = await Promise.all([
        db.hgetall(`gift:${pool}`),
        viewerUid ? db.sismember(`giftc:${pool}`, viewerUid) : Promise.resolve(false),
        db.scard(`giftc:${pool}`),
      ]);
      out[a.id] = { remaining: a.gift!.total > 0 ? Math.max(0, Number(h?.remaining ?? 0)) : -1, claimed: !!claimed, claims };
    }),
  );
  return out;
}

export async function claimAnnouncementGift(annId: string, email: string) {
  const h = await db.hgetall("ann");
  const a = h?.[annId] ? parse<Announcement>(h[annId]) : null;
  if (!a?.gift || annStatus(a) !== "live") return { ok: false as const, error: "Hadiah tidak tersedia." };
  return claimFromPool(annPool(a), a.gift, email);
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
  if (!hit) return false;
  if (ownerOf(hit.c) !== uid && !can((await getProfile(email)).role, "moderate")) return false;
  const doomed = [hit, ...items.filter((x) => x.c.parentId === id)];
  for (const x of doomed) {
    await db.lrem(`cm:${target}`, 1, typeof x.v === "string" ? x.v : JSON.stringify(x.v));
    await db.hdel(`cml:${target}`, x.c.id);
  }
  return true;
}
