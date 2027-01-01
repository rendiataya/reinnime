import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import { mediaRoot } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type P = { params: Promise<{ path: string[] }> };
const run = promisify(execFile);
const conversions = new Map<string, Promise<string>>();

async function probeCodecs(source: string): Promise<{ v?: string; pix?: string; a?: string }> {
  try {
    const { stdout } = await run("/usr/bin/ffprobe", [
      "-v", "error", "-show_entries", "stream=codec_type,codec_name,pix_fmt", "-of", "json", source,
    ], { timeout: 10000 });
    const streams = (JSON.parse(stdout) as { streams?: { codec_type?: string; codec_name?: string; pix_fmt?: string }[] }).streams || [];
    const v = streams.find((s) => s.codec_type === "video");
    const a = streams.find((s) => s.codec_type === "audio");
    return { v: v?.codec_name, pix: v?.pix_fmt, a: a?.codec_name };
  } catch {
    return {};
  }
}

async function playableMkv(source: string, size: number, modified: number) {
  const cacheDir = path.join(mediaRoot, ".cache");
  const key = createHash("sha256").update(`${source}:${size}:${modified}`).digest("hex");
  const output = path.join(cacheDir, `${key}.mp4`);
  try { await stat(output); return output; } catch { /* convert on first request */ }
  const existing = conversions.get(output);
  if (existing) return existing;
  const conversion = (async () => {
    await mkdir(cacheDir, { recursive: true });
    const temporary = `${output}.${process.pid}.tmp.mp4`;
    try {
      const { v, pix, a } = await probeCodecs(source);
      const copyV = v === "h264" && (!pix || pix === "yuv420p" || pix === "yuvj420p");
      const copyA = a === "aac";
      const vArgs = copyV
        ? ["-c:v", "copy"]
        : ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "23", "-threads", "1", "-pix_fmt", "yuv420p"];
      const aArgs = copyA ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "160k"];
      await run("/usr/bin/ffmpeg", [
        "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", source,
        "-map", "0:v:0", "-map", "0:a:0?", "-sn", "-dn",
        ...vArgs, ...aArgs,
        "-movflags", "+faststart", "-f", "mp4", temporary,
      ], { timeout: 6 * 60 * 60 * 1000, maxBuffer: 1024 * 1024 });
      await rename(temporary, output);
      return output;
    } catch (error) {
      await rm(temporary, { force: true });
      console.error("MKV conversion failed:", error);
      throw error;
    }
  })();
  conversions.set(output, conversion);
  try { return await conversion; } finally { conversions.delete(output); }
}

async function serve(request: Request, { params }: P) {
  const { path: parts } = await params;
  if (!parts.length || parts.some((p) => !/^[a-z0-9][a-z0-9._-]{0,179}$/i.test(p))) return new Response("Not found", { status: 404 });
  const root = path.resolve(mediaRoot);
  const file = path.resolve(root, ...parts);
  if (!file.startsWith(`${root}${path.sep}`) || !/\.(mp4|webm|mkv|vtt)$/i.test(file)) return new Response("Not found", { status: 404 });
  let info;
  try { info = await stat(file); } catch { return new Response("Not found", { status: 404 }); }
  if (!info.isFile()) return new Response("Not found", { status: 404 });

  let playable = file;
  if (file.toLowerCase().endsWith(".mkv")) {
    if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "Accept-Ranges": "bytes", "Content-Type": "video/mp4" } });
    try { playable = await playableMkv(file, info.size, info.mtimeMs); }
    catch { return new Response("MKV conversion failed. Check that the file has a supported video track.", { status: 500 }); }
    try { info = await stat(playable); } catch { return new Response("Media unavailable", { status: 500 }); }
  }

  const low = playable.toLowerCase();
  const contentType = low.endsWith(".vtt")
    ? "text/vtt; charset=utf-8"
    : low.endsWith(".webm")
      ? "video/webm"
      : "video/mp4";
  const headers = new Headers({ "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=3600", "Content-Type": contentType });
  const range = request.headers.get("range");
  if (!range) {
    headers.set("Content-Length", String(info.size));
    if (request.method === "HEAD") return new Response(null, { headers });
    return new Response(Readable.toWeb(createReadStream(playable)) as ReadableStream, { status: 200, headers });
  }
  const match = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
  const start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2] || 0));
  const end = match[2] && match[1] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
  if (start >= info.size || end < start) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
  headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`);
  headers.set("Content-Length", String(end - start + 1));
  if (request.method === "HEAD") return new Response(null, { status: 206, headers });
  return new Response(Readable.toWeb(createReadStream(playable, { start, end })) as ReadableStream, { status: 206, headers });
}

export const GET = serve;
export const HEAD = serve;
