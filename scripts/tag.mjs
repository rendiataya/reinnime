#!/usr/bin/env node
/**
 * Give / remove tags from the command line — the ONLY way to grant or revoke DEV.
 *
 *   npm run tag -- add    <email> <tagId>     e.g. npm run tag -- add someone@gmail.com dev
 *   npm run tag -- remove <email> <tagId>
 *   npm run tag -- user   <email>             show a user's role and tags
 *   npm run tag -- tags                       list all tag ids
 *
 * Needs the Upstash Redis REST URL + token in .env.local (or the environment):
 *   KV_REST_API_URL / KV_REST_API_TOKEN  (Vercel integration names)  or
 *   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Redis } from "@upstash/redis";

// --- load .env.local / .env without extra dependencies ---
for (const f of [".env.local", ".env"]) {
  const p = path.resolve(process.cwd(), f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const c = { red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m` };

if (!url || !token || url.startsWith("[")) {
  console.error(c.red("✗ Kredensial Redis tidak ditemukan."));
  console.error("  Tambahkan ke .env.local (ambil dari Vercel → Storage → reinime-db → Show secret):");
  console.error("    KV_REST_API_URL=https://....upstash.io");
  console.error("    KV_REST_API_TOKEN=....");
  process.exit(1);
}

const redis = new Redis({ url, token });
const DEV = "dev";
const uidOf = (email) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16);
const list = (v) => {
  const x = typeof v === "string" ? (() => { try { return JSON.parse(v); } catch { return []; } })() : v;
  return Array.isArray(x) ? x.map(String) : [];
};
const usage = () => {
  console.log(`
${c.bold("ReinNime tag CLI")}
  npm run tag -- add    <email> <tagId>   ${c.dim("pasang tag (pakai 'dev' untuk akses DEV)")}
  npm run tag -- remove <email> <tagId>   ${c.dim("lepas tag")}
  npm run tag -- user   <email>           ${c.dim("lihat role & tag user")}
  npm run tag -- tags                     ${c.dim("daftar semua tag")}
`);
  process.exit(1);
};

async function catalog() {
  const raw = (await redis.hgetall("tags")) || {};
  const tags = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "string" ? JSON.parse(v) : v]));
  tags[DEV] = { label: "DEV", ...(tags[DEV] || {}), system: true };
  return tags;
}

async function showUser(email) {
  const uid = uidOf(email);
  const h = await redis.hgetall(`u:${uid}`);
  if (!h) return console.log(c.dim(`  ${email} belum pernah login (uid ${uid}).`));
  const tags = await catalog();
  const role = h.role || "user";
  const userTags = list(h.tags).map((t) => tags[t]?.label || `${t} (dihapus)`);
  console.log(`  ${c.bold(h.name || h.gname || email)} ${c.dim(`<${email}> uid ${uid}`)}`);
  console.log(`  role : ${role === "dev" ? c.green("dev") : role}`);
  console.log(`  tags : ${userTags.length ? userTags.join(", ") : c.dim("(tidak ada)")}`);
  if (h.blocked) console.log(`  ${c.red("DIBLOKIR")}`);
}

const [cmd, email, tagId] = process.argv.slice(2);

try {
  if (cmd === "tags") {
    const tags = await catalog();
    console.log(c.bold("\nTag tersedia:"));
    for (const [id, t] of Object.entries(tags)) console.log(`  ${id.padEnd(24)} ${t.label}${t.system ? c.dim("  (sistem)") : ""}`);
    console.log();
  } else if (cmd === "user" && email) {
    await showUser(email);
  } else if ((cmd === "add" || cmd === "remove") && email && tagId) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error(`Email tidak valid: ${email}`);
    const uid = uidOf(email);
    const key = `u:${uid}`;
    const add = cmd === "add";

    if (tagId === DEV) {
      // DEV = role "dev" on the account (grants dashboard + moderation)
      if (add) {
        await redis.hset(key, { role: "dev", email });
        await redis.sadd("users", uid);
      } else {
        await redis.hdel(key, "role");
      }
      console.log(c.green(`✓ DEV ${add ? "dipasang ke" : "dilepas dari"} ${email}`));
      if (!add) console.log(c.dim("  Catatan: email yang ada di env DEV_EMAILS di Vercel tetap DEV sampai dihapus dari env itu."));
    } else {
      const tags = await catalog();
      if (add && !tags[tagId]) throw new Error(`Tag "${tagId}" tidak ada. Lihat daftar: npm run tag -- tags`);
      const h = (await redis.hgetall(key)) || {};
      const cur = list(h.tags);
      const next = add ? [...new Set([...cur, tagId])] : cur.filter((t) => t !== tagId);
      await redis.hset(key, { tags: JSON.stringify(next), email });
      await redis.sadd("users", uid);
      console.log(c.green(`✓ Tag "${tags[tagId]?.label || tagId}" ${add ? "dipasang ke" : "dilepas dari"} ${email}`));
    }
    await redis.hincrby("site", "ver", 1); // let open tabs pick up the change
    await showUser(email);
  } else {
    usage();
  }
} catch (e) {
  console.error(c.red(`✗ ${e.message}`));
  process.exit(1);
}
