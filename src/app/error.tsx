"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid place-items-center py-24 text-center">
      <h1 className="text-xl font-bold">Gagal memuat data</h1>
      <p className="muted mt-1 text-sm">Sumber sedang tidak bisa diakses. Coba lagi sebentar.</p>
      <button onClick={reset} className="mt-5 rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white">Coba lagi</button>
    </div>
  );
}
