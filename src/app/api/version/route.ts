import { getVersion } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Tiny endpoint polled by <AutoRefresh/> — returns the site-wide change counter. */
export async function GET() {
  const v = await getVersion().catch(() => 0);
  return Response.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
