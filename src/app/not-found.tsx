import Link from "next/link";
import { Home, Search } from "lucide-react";
import { LogoMark } from "@/components/Logo";

export const metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <div className="relative grid min-h-[70vh] place-items-center py-12 text-center">
      {/* soft accent glow (radial, so it fades out without hard edges) */}
      <div
        className="pointer-events-none absolute left-1/2 top-[38%] h-80 w-80 max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30"
        style={{ background: "radial-gradient(circle, var(--color-brand-500) 0%, transparent 70%)" }}
      />

      <div className="relative">
        <div className="flex items-center justify-center gap-2 sm:gap-4" aria-label="404">
          <span className="bg-gradient-to-b from-[var(--text)] to-[var(--muted)] bg-clip-text text-[96px] font-black leading-none tracking-tighter text-transparent sm:text-[150px]">4</span>
          <span className="nf-float inline-block">
            <LogoMark size={110} className="drop-shadow-[0_16px_40px_var(--color-brand-500)] sm:hidden" />
            <LogoMark size={150} className="hidden drop-shadow-[0_16px_40px_var(--color-brand-500)] sm:block" />
          </span>
          <span className="bg-gradient-to-b from-[var(--text)] to-[var(--muted)] bg-clip-text text-[96px] font-black leading-none tracking-tighter text-transparent sm:text-[150px]">4</span>
        </div>

        <h1 className="mt-6 text-2xl font-extrabold sm:text-3xl">Episode ini nggak ketemu</h1>
        <p className="muted mx-auto mt-2 max-w-md text-sm sm:text-base">
          Halaman yang kamu cari mungkin sudah dipindah, dihapus, atau linknya salah ketik.
          Yuk balik dan cari tontonan lain!
        </p>

        <form action="/search" className="relative mx-auto mt-6 max-w-sm">
          <Search size={17} className="muted pointer-events-none absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            name="q"
            type="search"
            placeholder="Cari judul anime…"
            className="surface bordered h-11 w-full rounded-full border pl-11 pr-4 text-sm outline-none focus:border-brand-500"
          />
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Link href="/" className="flex items-center gap-2 rounded-full bg-brand-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
            <Home size={16} /> Ke Home
          </Link>
          <Link href="/latest" className="surface-2 rounded-full px-5 py-2.5 text-sm font-semibold hover:text-brand-500">
            Episode Terbaru
          </Link>
          <Link href="/genre" className="surface-2 rounded-full px-5 py-2.5 text-sm font-semibold hover:text-brand-500">
            Jelajahi Genre
          </Link>
        </div>
      </div>
    </div>
  );
}
