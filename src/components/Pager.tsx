import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pager({
  page,
  hasNext,
  make,
}: {
  page: number;
  hasNext: boolean;
  make: (p: number) => string;
}) {
  const btn = "surface bordered flex items-center gap-1 rounded-full border px-4 py-2 text-sm font-medium hover:border-brand-500 hover:text-brand-500";
  return (
    <div className="mt-8 flex items-center justify-center gap-3">
      {page > 1 && (
        <Link href={make(page - 1)} className={btn}>
          <ChevronLeft size={16} /> Sebelumnya
        </Link>
      )}
      <span className="muted text-sm">Hal. {page}</span>
      {hasNext && (
        <Link href={make(page + 1)} className={btn}>
          Berikutnya <ChevronRight size={16} />
        </Link>
      )}
    </div>
  );
}
