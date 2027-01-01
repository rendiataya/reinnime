import { NextResponse } from "next/server";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import { knSearch, search, titleKey, ylSearch } from "@/lib/scraper";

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

  const seen = new Set<string>();
  const items = [...shRes.items, ...kn, ...yl]
    .map((c) => ({
      slug: c.slug.replace(/^(kn|sh|od|op|yl)--/, ""),
      rawSlug: c.slug,
      title: c.title,
      image: c.image,
      status: c.status || "",
    }))
    .filter((c) => {
      const k = titleKey(c.title);
      if (!c.slug || !k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 12);

  return NextResponse.json({ items });
}
