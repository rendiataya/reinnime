import { NextResponse } from "next/server";
import { createWriteStream } from "node:fs";
import { mkdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import { mediaRoot } from "@/lib/media";
import { enqueueDownscale, RESOLUTIONS, type Resolution } from "@/lib/mediaQueue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{0,179}$/i;
const SAFE_EP = /^\d+(?:\.\d+)?$/;
const ALLOWED_EXT = new Set(["mp4", "mkv", "webm"]);
const RES_ORDER: Record<Resolution, number> = { "1080p": 1080, "720p": 720, "480p": 480, "360p": 360 };

/**
 * Pure streaming upload directly to disk so large video files (500MB–2GB) never buffer
 * in RAM on a 1 GB VPS. Metadata is passed via query string:
 *   ?slug=...&episode=12&resolution=1080p&ext=mp4&downscale=720p,360p
 */
export async function POST(req: Request) {
  const me = await getMe();
  if (!me || me.blocked || !can(me.role, "dashboard")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const sp = new URL(req.url).searchParams;
  const slug = (sp.get("slug") || "").trim().replace(/^(kn|sh|od|op|yl)--/, "");
  const episode = (sp.get("episode") || "").trim();
  const resolution = (sp.get("resolution") || "").trim().toLowerCase() as Resolution;
  const ext = (sp.get("ext") || "mp4").trim().toLowerCase().replace(/^\./, "");
  const downscaleRaw = (sp.get("downscale") || "").trim();

  if (!SAFE_SLUG.test(slug)) {
    return NextResponse.json({ error: "Slug anime tidak valid." }, { status: 400 });
  }
  if (!SAFE_EP.test(episode)) {
    return NextResponse.json({ error: "Nomor episode tidak valid (contoh: 1 atau 12)." }, { status: 400 });
  }
  if (!RESOLUTIONS.includes(resolution)) {
    return NextResponse.json({ error: "Resolusi harus 1080p, 720p, 480p, atau 360p." }, { status: 400 });
  }
  if (!ALLOWED_EXT.has(ext)) {
    return NextResponse.json({ error: "Format file harus .mp4, .mkv, atau .webm." }, { status: 400 });
  }
  if (!req.body) {
    return NextResponse.json({ error: "File video kosong." }, { status: 400 });
  }

  const epDir = path.resolve(mediaRoot, slug, `episode-${episode}`);
  if (!epDir.startsWith(path.resolve(mediaRoot) + path.sep)) {
    return NextResponse.json({ error: "Path tidak valid." }, { status: 400 });
  }

  await mkdir(epDir, { recursive: true });
  const filename = `${resolution}.${ext}`;
  const destPath = path.join(epDir, filename);
  const tmpPath = path.join(epDir, `.upload-${Date.now()}-${filename}.part`);

  try {
    const nodeStream = Readable.fromWeb(req.body as unknown as WebReadableStream);
    await pipeline(nodeStream, createWriteStream(tmpPath));
    await rename(tmpPath, destPath);
  } catch (e) {
    await unlink(tmpPath).catch(() => {});
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Upload gagal saat menulis file." },
      { status: 500 },
    );
  }

  // Enqueue lower-resolution downscale jobs if requested
  const targets = downscaleRaw
    .split(",")
    .map((s) => s.trim().toLowerCase() as Resolution)
    .filter((r) => RESOLUTIONS.includes(r) && RES_ORDER[r] < RES_ORDER[resolution]);

  const queuedJobs = [...new Set(targets)].map((targetRes) =>
    enqueueDownscale({
      slug,
      episode,
      fromRes: resolution,
      targetRes,
      srcPath: destPath,
      destPath: path.join(epDir, `${targetRes}.mp4`),
    }),
  );

  return NextResponse.json({
    ok: true,
    slug,
    episode,
    file: filename,
    queued: queuedJobs.map((j) => ({ id: j.id, targetRes: j.targetRes, status: j.status })),
  });
}
