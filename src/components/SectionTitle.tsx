import Link from "next/link";

export default function SectionTitle({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between">
      <h2 className="flex items-center gap-2 text-lg font-bold md:text-xl">
        <span className="h-5 w-1 rounded-full bg-brand-500" />
        {title}
      </h2>
      {href && (
        <Link href={href} className="text-sm font-medium text-brand-500 hover:underline">
          Lihat semua
        </Link>
      )}
    </div>
  );
}
