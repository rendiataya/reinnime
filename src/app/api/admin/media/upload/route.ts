import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { promisify } from "node:util";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import { mediaRoot } from "@/lib/media";
import { enqueueDownscale, RESOLUTIONS, type Resolution } from "@/lib/mediaQueue";

const run = promisify(execFile);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{0,179}$/i;
const SAFE_EP = /^\d+(?:\.\d+)?$/;
const ALLOWED_EXT = new Set(["mp4", "mkv", "webm"]);
const RES_ORDER: Record<Resolution, number> = { "1080p": 1080, "720p": 720, "480p": 480, "360p": 360 };

/** Extract first text subtitle track from MKV to WebVTT (sub.vtt) in ~0.2s. */
async function extractSubVtt(mkvPath: string, epDir: string): Promise<boolean> {
  const out = path.join(epDir, "sub.vtt");
  const tmp = path.join(epDir, `.sub-${Date.now()}.vtt`);
  try {
    await run("/usr/bin/ffmpeg", [
      "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
      "-i", mkvPath, "-map", "0:s:0", "-f", "webvtt", tmp,
    ], { timeout: 30000 });
    await rename(tmp, out);
    return true;
  } catch {
    await unlink(tmp).catch(() => {});
    return false;
  }
}

/** Fast lossless remux (~1s) when MKV is already H.264/yuv420p so it plays immediately in all browsers. */
async function tryFastRemux(mkvPath: string, mp4Path: string): Promise<boolean> {
  try {
    const { stdout } = await run("/usr/bin/ffprobe", [
      "-v", "error", "-show_entries", "stream=codec_type,codec_name,pix_fmt", "-of", "json", mkvPath,
    ], { timeout: 10000 });
    const streams = (JSON.parse(stdout) as { streams?: { codec_type?: string; codec_name?: string; pix_fmt?: string }[] }).streams || [];
    const v = streams.find((s) => s.codec_type === "video");
    const a = streams.find((s) => s.codec_type === "audio");
    if (v?.codec_name !== "h264" || (v.pix_fmt && v.pix_fmt !== "yuv420p" && v.pix_fmt !== "yuvj420p")) return false;
    const tmp = `${mp4Path}.${Date.now()}.remux.mp4`;
    try {
      await run("/usr/bin/ffmpeg", [
        "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
        "-i", mkvPath, "-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn",
        "-c:v", "copy", ...(a?.codec_name === "aac" ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "160k"]),
        "-movflags", "+faststart", "-f", "mp4", tmp,
      ], { timeout: 120000 });
      await rename(tmp, mp4Path);
      return true;
    } catch {
      await unlink(tmp).catch(() => {});
      return false;
    }
  } catch {
    return false;
  }
}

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

  // For MKV uploads: immediately extract WebVTT softsub + fast-remux H.264 to MP4
  let subtitleExtracted = false;
  let remuxedMp4 = false;
  if (ext === "mkv") {
    [subtitleExtracted, remuxedMp4] = await Promise.all([
      extractSubVtt(destPath, epDir),
      tryFastRemux(destPath, path.join(epDir, `${resolution}.mp4`)),
    ]);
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
    file: remuxedMp4 ? `${resolution}.mp4` : filename,
    subtitleExtracted,
    queued: queuedJobs.map((j) => ({ id: j.id, targetRes: j.targetRes, status: j.status })),
  });
}
