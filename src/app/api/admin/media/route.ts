import { NextResponse } from "next/server";
import { rm, unlink } from "node:fs/promises";
import path from "node:path";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import { mediaRoot } from "@/lib/media";
import { getDownscaleJobs, listLocalMedia } from "@/lib/mediaQueue";

const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{0,179}$/i;
const SAFE_EP = /^\d+(?:\.\d+)?$/;
const SAFE_FILE = /^(1080p|720p|480p|360p)\.(mp4|mkv|webm)$/i;

async function requireAdmin() {
  const me = await getMe();
  if (!me || me.blocked || !can(me.role, "dashboard")) return null;
  return me;
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const [media, jobs] = await Promise.all([listLocalMedia(), Promise.resolve(getDownscaleJobs())]);
  return NextResponse.json({ media, jobs });
}

export async function DELETE(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as {
    slug?: string;
    episode?: string;
    file?: string;
  } | null;
  const slug = (body?.slug || "").trim();
  const episode = (body?.episode || "").trim();
  const file = (body?.file || "").trim();

  if (!SAFE_SLUG.test(slug) || !SAFE_EP.test(episode)) {
    return NextResponse.json({ error: "Parameter slug atau episode tidak valid." }, { status: 400 });
  }

  const epDir = path.resolve(mediaRoot, slug, `episode-${episode}`);
  if (!epDir.startsWith(path.resolve(mediaRoot) + path.sep)) {
    return NextResponse.json({ error: "Path tidak valid." }, { status: 400 });
  }

  try {
    if (file) {
      if (!SAFE_FILE.test(file)) {
        return NextResponse.json({ error: "Nama file tidak valid." }, { status: 400 });
      }
      await unlink(path.join(epDir, file));
      // Also remove cached transcoded mp4 if an mkv was deleted
      if (file.toLowerCase().endsWith(".mkv")) {
        const base = file.replace(/\.mkv$/i, ".mp4");
        await unlink(path.join(epDir, ".cache", base)).catch(() => {});
      }
    } else {
      await rm(epDir, { recursive: true, force: true });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menghapus file." },
      { status: 500 },
    );
  }
}
