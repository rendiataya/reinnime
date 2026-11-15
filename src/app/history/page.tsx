import Link from "next/link";
import { History } from "lucide-react";
import { getHistory } from "@/lib/db";
import { getMe } from "@/lib/me";
import HistoryList, { fmtDur } from "@/components/HistoryList";
import SectionTitle from "@/components/SectionTitle";

export const metadata = { title: "Riwayat", robots: { index: false, follow: true } };

export default async function HistoryPage() {
  const me = await getMe();
  if (!me) {
    return (
      <div className="grid place-items-center py-24 text-center">
        <History size={44} className="text-brand-500" />
        <h1 className="mt-4 text-xl font-bold">Lanjutkan tontonanmu</h1>
        <p className="muted mt-1 text-sm">Masuk untuk menyimpan riwayat & progres nonton.</p>
        <Link href="/login" className="mt-5 rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white">Masuk</Link>
      </div>
    );
  }
  const items = await getHistory(me.uid);
  const done = items.reduce((n, h) => n + h.completed, 0);
  const total = items.reduce((n, h) => n + h.totalSec, 0);
  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle title="Riwayat Nonton" />
      <p className="muted -mt-2 mb-4 text-xs">
        {items.length} anime · {done} episode selesai · {fmtDur(total)} ditonton. Progres dihitung dari lama halaman nonton terbuka & aktif.
      </p>
      <HistoryList items={items} own />
    </div>
  );
}
