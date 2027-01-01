import { NextResponse } from "next/server";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import { dedupeCards, knSearch, search, ylSearch } from "@/lib/scraper";

export async function GET(req: Request) {
  const me = await getMe();
  if (!me || me.blocked || !can(me.role, "dashboard")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  const q = new URL(req.url).searchParams.get("q")?.trim() || "";
  if (q.length < 2) return NextResponse.json({ items: [] });

  const [shRes, kn, yl] = await Promise.all([
    search(q, 1).catch(() => ({ items: [] })),
    knSearch(q, 1).catch(() => []),
    ylSearch(q).catch(() => []),
  ]);

  const items = dedupeCards(
    [...shRes.items, ...kn, ...yl]
      .map((c) => ({
        slug: c.slug.replace(/^(kn|sh|od|op|yl)--/, ""),
        rawSlug: c.slug,
        title: c.title,
        image: c.image,
        status: c.status || "",
      }))
      .filter((c) => !!c.slug),
  ).slice(0, 12);

  return NextResponse.json({ items });
}
