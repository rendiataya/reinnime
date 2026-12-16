import { NextResponse } from "next/server";
import { findOnSite, isAlt } from "@/lib/scraper";

/**
 * /go?q=<title>&alt=<od--slug> — open the series on ReinNime (used by the schedule):
 * the Kuronime page when it has the title, otherwise Samehadaku, then the other sources.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").slice(0, 200);
  const alt = url.searchParams.get("alt") || "";
  let slug = q ? await findOnSite([q]).catch(() => null) : null;
  if (!slug && isAlt(alt) && /^[^\s/?#%<>"'\\]{1,200}$/u.test(alt)) slug = alt;
  const to = slug ? `/anime/${encodeURIComponent(slug)}` : `/search?q=${encodeURIComponent(q)}`;
  return NextResponse.redirect(new URL(to, url.origin), 307);
}
