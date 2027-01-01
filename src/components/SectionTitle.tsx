import Link from "next/link";

export default function SectionTitle({
  title,
  subtitle,
  href,
  hrefLabel = "Lihat semua →",
}: {
  title: string;
  subtitle?: string;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 className="text-lg font-extrabold tracking-tight md:text-xl">{title}</h2>
        {subtitle && <span className="muted text-xs font-medium">{subtitle}</span>}
      </div>
      {href && (
        <Link href={href} className="shrink-0 text-xs font-semibold text-brand-500 hover:underline">
          {hrefLabel}
        </Link>
      )}
    </div>
  );
}
