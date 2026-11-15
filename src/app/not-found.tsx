import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid place-items-center py-24 text-center">
      <h1 className="text-5xl font-black text-brand-500">404</h1>
      <p className="muted mt-2">Halaman tidak ditemukan.</p>
      <Link href="/" className="mt-5 rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white">Ke Home</Link>
    </div>
  );
}
