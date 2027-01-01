import "server-only";
import { spawn } from "node:child_process";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { mediaRoot } from "@/lib/media";

export const RESOLUTIONS = ["1080p", "720p", "480p", "360p"] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

const HEIGHT_OF: Record<Resolution, number> = {
  "1080p": 1080,
  "720p": 720,
  "480p": 480,
  "360p": 360,
};

export type DownscaleJob = {
  id: string;
  slug: string;
  episode: string;
  fromRes: Resolution;
  targetRes: Resolution;
  srcPath: string;
  destPath: string;
  status: "queued" | "running" | "done" | "error";
  error?: string;
  createdAt: number;
  finishedAt?: number;
};

type QueueState = {
  jobs: DownscaleJob[];
  running: boolean;
};

const g = globalThis as unknown as { __rnMediaQueue?: QueueState };
const state: QueueState = (g.__rnMediaQueue ??= { jobs: [], running: false });

export function getDownscaleJobs(): Omit<DownscaleJob, "srcPath" | "destPath">[] {
  return state.jobs.slice(0, 30).map(({ srcPath: _s, destPath: _d, ...rest }) => rest);
}

export function enqueueDownscale(opts: {
  slug: string;
  episode: string;
  fromRes: Resolution;
  targetRes: Resolution;
  srcPath: string;
  destPath: string;
}): DownscaleJob {
  const job: DownscaleJob = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ...opts,
    status: "queued",
    createdAt: Date.now(),
  };
  state.jobs.unshift(job);
  if (state.jobs.length > 50) state.jobs.length = 50;
  void processNext();
  return job;
}

async function processNext() {
  if (state.running) return;
  // FIFO among queued jobs (oldest queued first)
  const next = [...state.jobs].reverse().find((j) => j.status === "queued");
  if (!next) return;
  state.running = true;
  next.status = "running";
  try {
    await runFfmpegDownscale(next.srcPath, next.destPath, HEIGHT_OF[next.targetRes]);
    next.status = "done";
  } catch (e) {
    next.status = "error";
    next.error = e instanceof Error ? e.message.slice(0, 200) : "Konversi gagal";
  } finally {
    next.finishedAt = Date.now();
    state.running = false;
    void processNext();
  }
}

/**
 * Low-priority, single-threaded H.264/AAC downscale so a 1 vCPU / 1 GB RAM VPS
 * stays responsive while encoding. Writes to a temp file and renames atomically.
 */
async function runFfmpegDownscale(src: string, dest: string, height: number): Promise<void> {
  await mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${Date.now()}.tmp.mp4`;
  const args = [
    "-n", "19",
    "ffmpeg",
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-i", src,
    "-map", "0:v:0",
    "-map", "0:a:0?",
    "-vf", `scale=-2:${height}`,
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", height <= 480 ? "26" : "24",
    "-pix_fmt", "yuv420p",
    "-threads", "1",
    "-c:a", "aac",
    "-b:a", height <= 480 ? "96k" : "128k",
    "-ac", "2",
    "-movflags", "+faststart",
    "-max_muxing_queue_size", "1024",
    tmp,
  ];

  await new Promise<void>((resolve, reject) => {
    const proc = spawn("nice", args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    proc.stderr.on("data", (d) => {
      if (err.length < 1000) err += d.toString("utf8");
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(err.trim() || `ffmpeg keluar dengan kode ${code}`));
    });
  }).catch(async (e) => {
    await unlink(tmp).catch(() => {});
    throw e;
  });

  await rename(tmp, dest);
}

export type LocalMediaEntry = {
  slug: string;
  episodes: {
    episode: string;
    files: { name: string; resolution: string; size: number; url: string }[];
  }[];
};

/** Scan /srv/reinnime-media and list all uploaded anime, episodes, and video files. */
export async function listLocalMedia(): Promise<LocalMediaEntry[]> {
  let slugs: string[] = [];
  try {
    slugs = (await readdir(mediaRoot)).filter((s) => !s.startsWith("."));
  } catch {
    return [];
  }

  const out: LocalMediaEntry[] = [];
  for (const slug of slugs.sort()) {
    const animeDir = path.join(mediaRoot, slug);
    let epDirs: string[] = [];
    try {
      epDirs = (await readdir(animeDir)).filter((d) => /^episode-[\d.]+$/i.test(d));
    } catch {
      continue;
    }

    const episodes: LocalMediaEntry["episodes"] = [];
    for (const epDir of epDirs) {
      const epNum = epDir.replace(/^episode-/i, "");
      const fullEpDir = path.join(animeDir, epDir);
      let rawFiles: string[] = [];
      try {
        rawFiles = await readdir(fullEpDir);
      } catch {
        continue;
      }

      const files: LocalMediaEntry["episodes"][number]["files"] = [];
      for (const name of rawFiles) {
        if (name.startsWith(".") || name.includes(".tmp.")) continue;
        const m = name.match(/^(1080p|720p|480p|360p)\.(mp4|mkv|webm)$/i);
        if (!m) continue;
        try {
          const st = await stat(path.join(fullEpDir, name));
          if (!st.isFile()) continue;
          files.push({
            name,
            resolution: m[1].toLowerCase(),
            size: st.size,
            url: `/api/media/${encodeURIComponent(slug)}/episode-${epNum}/${encodeURIComponent(name)}`,
          });
        } catch {
          /* skip */
        }
      }
      if (files.length) {
        files.sort((a, b) => parseInt(b.resolution) - parseInt(a.resolution));
        episodes.push({ episode: epNum, files });
      }
    }
    if (episodes.length) {
      episodes.sort((a, b) => Number(b.episode) - Number(a.episode));
      out.push({ slug, episodes });
    }
  }
  return out;
}
