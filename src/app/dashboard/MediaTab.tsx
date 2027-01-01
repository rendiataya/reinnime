"use client";
import { CheckCircle2, Film, Loader2, RefreshCw, Search, Trash2, Upload, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDialog } from "@/components/Dialog";

type AnimeHit = { slug: string; rawSlug: string; title: string; image: string; status: string };
type MediaEntry = {
  slug: string;
  episodes: {
    episode: string;
    files: { name: string; resolution: string; size: number; url: string }[];
  }[];
};
type Job = {
  id: string;
  slug: string;
  episode: string;
  fromRes: string;
  targetRes: string;
  status: "queued" | "running" | "done" | "error";
  error?: string;
  createdAt: number;
  finishedAt?: number;
};

const ALL_RES = ["1080p", "720p", "480p", "360p"] as const;
const RES_NUM: Record<string, number> = { "1080p": 1080, "720p": 720, "480p": 480, "360p": 360 };

const card = "surface bordered rounded-2xl border p-4 md:p-5";
const input = "surface-2 h-10 w-full rounded-xl px-3 text-sm outline-none focus:ring-2 focus:ring-brand-500";
const label = "muted mb-1 block text-[11px] font-semibold uppercase tracking-wide";

const fmtBytes = (n: number) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;

export default function MediaTab() {
  const dialog = useDialog();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<AnimeHit[]>([]);
  const [selectedTitle, setSelectedTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [episode, setEpisode] = useState("1");
  const [resolution, setResolution] = useState<(typeof ALL_RES)[number]>("1080p");
  const [downscale, setDownscale] = useState<string[]>(["720p", "360p"]);
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; loaded: number; total: number } | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [media, setMedia] = useState<MediaEntry[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const loadList = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/media", { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { media?: MediaEntry[]; jobs?: Job[] };
      setMedia(d.media || []);
      setJobs(d.jobs || []);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  // Auto-poll every 4s while any downscale job is queued or running
  const hasActiveJob = jobs.some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    if (!hasActiveJob) return;
    const t = setInterval(() => void loadList(), 4000);
    return () => clearInterval(t);
  }, [hasActiveJob, loadList]);

  // Keep downscale targets strictly lower than chosen upload resolution
  const lowerRes = ALL_RES.filter((r) => RES_NUM[r] < RES_NUM[resolution]);
  useEffect(() => {
    setDownscale((prev) => prev.filter((r) => RES_NUM[r] < RES_NUM[resolution]));
  }, [resolution]);

  const toggleDownscale = (r: string) =>
    setDownscale((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const doSearch = async () => {
    const q = query.trim();
    if (q.length < 2) return;
    setSearching(true);
    try {
      const r = await fetch(`/api/admin/media/search?q=${encodeURIComponent(q)}`);
      if (r.ok) {
        const d = (await r.json()) as { items?: AnimeHit[] };
        setHits(d.items || []);
      }
    } finally {
      setSearching(false);
    }
  };

  const doUpload = () => {
    if (!slug.trim() || !episode.trim() || !file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
    if (!["mp4", "mkv", "webm"].includes(ext)) {
      setNotice({ ok: false, text: "Format file harus .mp4, .mkv, atau .webm." });
      return;
    }

    setUploading(true);
    setNotice(null);
    setProgress({ pct: 0, loaded: 0, total: file.size });

    const qs = new URLSearchParams({
      slug: slug.trim(),
      episode: episode.trim(),
      resolution,
      ext,
      downscale: downscale.join(","),
    });

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/admin/media/upload?${qs.toString()}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setProgress({ pct: Math.round((e.loaded / e.total) * 100), loaded: e.loaded, total: e.total });
      }
    };
    xhr.onload = () => {
      setUploading(false);
      setProgress(null);
      try {
        const res = JSON.parse(xhr.responseText || "{}") as { ok?: boolean; error?: string; file?: string; queued?: { targetRes: string }[] };
        if (xhr.status >= 200 && xhr.status < 300 && res.ok) {
          const extra = res.queued?.length
            ? ` · Antrian downscale: ${res.queued.map((q) => q.targetRes).join(", ")}`
            : "";
          setNotice({ ok: true, text: `Berhasil upload ${res.file} untuk Episode ${episode}${extra}` });
          setFile(null);
          if (fileRef.current) fileRef.current.value = "";
          void loadList();
        } else {
          setNotice({ ok: false, text: res.error || `Upload gagal (HTTP ${xhr.status})` });
        }
      } catch {
        setNotice({ ok: false, text: `Upload gagal (HTTP ${xhr.status})` });
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setProgress(null);
      setNotice({ ok: false, text: "Koneksi terputus saat upload." });
    };
    xhr.send(file);
  };

  const delFile = async (targetSlug: string, ep: string, filename: string) => {
    const yes = await dialog.confirm({
      title: "Hapus file video?",
      message: `Hapus ${targetSlug} · Episode ${ep} (${filename}) dari server?`,
      confirmText: "Hapus",
    });
    if (!yes) return;
    const r = await fetch("/api/admin/media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: targetSlug, episode: ep, file: filename }),
    });
    if (r.ok) void loadList();
  };

  return (
    <div className="space-y-5">
      {/* Upload Form */}
      <div className={card}>
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Upload size={17} className="text-brand-500" /> Upload Video Anime
        </h2>
        <p className="muted mt-1 text-xs">
          Video yang diupload akan otomatis diprioritaskan di player bawaan ReinNime. Upload di-stream langsung ke disk agar hemat RAM.
        </p>

        {/* Step 1: Search & pick anime */}
        <div className="mt-4">
          <label className={label}>1. Cari &amp; Pilih Anime</label>
          <div className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void doSearch(); } }}
              placeholder="Ketik judul anime (mis. toumei na yoru, suzume)…"
              className={input}
            />
            <button
              type="button"
              onClick={() => void doSearch()}
              disabled={searching}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-xs font-bold text-white transition hover:bg-brand-600 disabled:opacity-60"
            >
              {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              Cari
            </button>
          </div>

          {hits.length > 0 && (
            <div className="mt-2.5 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {hits.map((h) => {
                const picked = slug === h.slug;
                return (
                  <button
                    key={h.slug}
                    type="button"
                    onClick={() => {
                      setSlug(h.slug);
                      setSelectedTitle(h.title);
                      setHits([]);
                    }}
                    className={`surface-2 flex items-center gap-2.5 rounded-xl p-2 text-left transition hover:ring-1 hover:ring-brand-500 ${
                      picked ? "ring-2 ring-brand-500" : ""
                    }`}
                  >
                    {h.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={h.image} alt="" referrerPolicy="no-referrer" className="h-12 w-9 shrink-0 rounded object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="line-clamp-1 text-xs font-bold">{h.title}</p>
                      <p className="muted truncate text-[10px]">{h.slug}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 2: Slug, Episode, Resolution */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className={label}>
              Slug Anime {selectedTitle && <span className="normal-case text-brand-500">({selectedTitle})</span>}
            </label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="toumei-na-yoru-ni-kakeru-..."
              className={input}
            />
          </div>
          <div className="sm:col-span-3">
            <label className={label}>Episode</label>
            <input
              value={episode}
              onChange={(e) => setEpisode(e.target.value)}
              placeholder="12"
              className={input}
            />
          </div>
          <div className="sm:col-span-3">
            <label className={label}>Resolusi File</label>
            <select
              value={resolution}
              onChange={(e) => setResolution(e.target.value as (typeof ALL_RES)[number])}
              className={input}
            >
              {ALL_RES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 3: Auto-Downscale options */}
        {lowerRes.length > 0 && (
          <div className="mt-4">
            <label className={label}>Otomatis Downscale ke MP4 (Background, 1 per 1)</label>
            <div className="flex flex-wrap items-center gap-2">
              {lowerRes.map((r) => {
                const on = downscale.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleDownscale(r)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      on ? "bg-brand-500 text-white" : "surface-2 muted hover:text-[var(--text)]"
                    }`}
                  >
                    {on ? "✓ " : "+ "}
                    {r}
                  </button>
                );
              })}
              <span className="muted text-[11px]">
                Berjalan pelan (prioritas rendah) di VPS agar web tetap lancar.
              </span>
            </div>
          </div>
        )}

        {/* Step 4: File picker & submit */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            ref={fileRef}
            type="file"
            accept=".mp4,.mkv,.webm,video/mp4,video/x-matroska,video/webm"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="surface-2 flex-1 rounded-xl p-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
          />
          <button
            type="button"
            disabled={uploading || !slug.trim() || !episode.trim() || !file}
            onClick={doUpload}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-600 disabled:opacity-50"
          >
            {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            {uploading ? "Mengupload…" : "Upload Video"}
          </button>
        </div>

        {file && !uploading && (
          <p className="muted mt-2 text-xs">
            Siap upload: <strong className="text-[var(--text)]">{file.name}</strong> ({fmtBytes(file.size)})
          </p>
        )}

        {progress && (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-xs font-semibold">
              <span>Mengupload ke VPS… {progress.pct}%</span>
              <span className="muted tabular-nums">
                {fmtBytes(progress.loaded)} / {fmtBytes(progress.total)}
              </span>
            </div>
            <div className="surface-2 h-2 w-full overflow-hidden rounded-full">
              <div className="h-full bg-brand-500 transition-all" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>
        )}

        {notice && (
          <p className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
            notice.ok ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"
          }`}>
            {notice.text}
          </p>
        )}
      </div>

      {/* Background Downscale Queue */}
      {jobs.length > 0 && (
        <div className={card}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              {hasActiveJob && <Loader2 size={15} className="animate-spin text-brand-500" />}
              Antrian Auto-Downscale ({jobs.length})
            </h2>
            <button
              type="button"
              onClick={() => void loadList()}
              className="surface-2 flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
            >
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
          <div className="space-y-2">
            {jobs.map((j) => (
              <div key={j.id} className="surface-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold">{j.slug}</span>
                  <span className="muted"> · Ep {j.episode} · {j.fromRes} → {j.targetRes}</span>
                  {j.error && <p className="mt-0.5 text-[11px] text-rose-400">{j.error}</p>}
                </div>
                <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  j.status === "done"
                    ? "bg-emerald-500/15 text-emerald-400"
                    : j.status === "error"
                      ? "bg-rose-500/15 text-rose-400"
                      : j.status === "running"
                        ? "bg-brand-500/20 text-brand-400"
                        : "surface text-[var(--muted)]"
                }`}>
                  {j.status === "running" && <Loader2 size={11} className="animate-spin" />}
                  {j.status === "done" && <CheckCircle2 size={11} />}
                  {j.status === "error" && <XCircle size={11} />}
                  {j.status === "running" ? "Memproses…" : j.status === "queued" ? "Menunggu" : j.status === "done" ? "Selesai" : "Gagal"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Local Media Library */}
      <div className={card}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Film size={17} className="text-brand-500" /> Video Lokal di VPS ({media.length} judul)
          </h2>
          <button
            type="button"
            onClick={() => void loadList()}
            className="surface-2 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold hover:text-brand-500"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        {loadingList ? (
          <p className="muted py-6 text-center text-xs">Memuat daftar video…</p>
        ) : !media.length ? (
          <p className="muted py-6 text-center text-xs">Belum ada video lokal di server.</p>
        ) : (
          <div className="space-y-3">
            {media.map((m) => (
              <div key={m.slug} className="surface-2 rounded-xl p-3">
                <p className="text-sm font-bold">{m.slug}</p>
                <div className="mt-2 space-y-2">
                  {m.episodes.map((ep) => (
                    <div key={ep.episode} className="surface flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs">
                      <span className="font-bold text-brand-500">EP {ep.episode}</span>
                      <div className="flex flex-wrap gap-1.5">
                        {ep.files.map((f) => (
                          <span
                            key={f.name}
                            className="surface-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium"
                          >
                            <span>{f.name}</span>
                            <span className="muted text-[10px]">({fmtBytes(f.size)})</span>
                            <button
                              type="button"
                              aria-label={`Hapus ${f.name}`}
                              onClick={() => void delFile(m.slug, ep.episode, f.name)}
                              className="muted transition hover:text-rose-400"
                            >
                              <Trash2 size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
