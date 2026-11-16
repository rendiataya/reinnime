import { NextResponse } from "next/server";
import { findOnSite } from "@/lib/scraper";

/**
 * /go?q=<title>&q2=<alt title> — open the matching anime page on ReinNime (used by the
 * airing schedule). Falls back to the search page when nothing matches.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").slice(0, 200);
  const q2 = (url.searchParams.get("q2") || "").slice(0, 200);
  const slug = q ? await findOnSite([q, q2]).catch(() => null) : null;
  const to = slug ? `/anime/${encodeURIComponent(slug)}` : `/search?q=${encodeURIComponent(q)}`;
  return NextResponse.redirect(new URL(to, url.origin), 307);
}
