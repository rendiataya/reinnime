import { notFound } from "next/navigation";
import { cleanSlug, getBatch } from "@/lib/scraper";
import Downloads from "@/components/Downloads";
import { ShareButton } from "@/components/Actions";

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P) {
  const slug = cleanSlug((await params).slug);
  const b = await getBatch(slug).catch(() => null);
  if (!b) return { title: "Batch" };
  return {
    title: `Download ${b.title} Sub Indo`,
    description: `Download batch ${b.title} subtitle Indonesia lengkap berbagai resolusi di ReinNime.`,
    alternates: { canonical: `/batch/${slug}` },
  };
}

export default async function BatchPage({ params }: P) {
  const b = await getBatch((await params).slug);
  if (!b) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <div className="surface bordered flex flex-col gap-5 rounded-2xl border p-5 sm:flex-row sm:items-center">
        {b.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.image} alt="" referrerPolicy="no-referrer" className="mx-auto aspect-[3/4] w-32 rounded-xl object-cover sm:mx-0" />
        )}
        <div className="min-w-0">
          <span className="rounded-full bg-brand-500/10 px-3 py-1 text-xs font-bold text-brand-500">BATCH</span>
          <h1 className="mt-2 text-xl font-extrabold md:text-2xl">{b.title}</h1>
          <div className="mt-4 flex flex-wrap gap-2">
            <Downloads groups={b.downloads} label="Download Batch" />
            <ShareButton title={b.title} />
          </div>
          {!b.downloads.length && <p className="muted mt-3 text-sm">Link download belum tersedia.</p>}
        </div>
      </div>
    </div>
  );
}
