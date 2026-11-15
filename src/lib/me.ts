import "server-only";
import { cache } from "react";
import { auth } from "@/auth";
import { getProfile, type Profile } from "@/lib/db";

/** Current user (session + stored profile), memoized per request. */
export const getMe = cache(async (): Promise<(Profile & { email: string }) | null> => {
  const s = await auth();
  const email = s?.user?.email;
  if (!email) return null;
  const p = await getProfile(email, { name: s.user?.name, image: s.user?.image }).catch(() => null);
  return p ? { ...p, email } : null;
});

/** Shape that is safe to pass to client components (no email). */
export const publicMe = (m: Awaited<ReturnType<typeof getMe>>) =>
  m ? { uid: m.uid, name: m.name, image: m.image, level: m.level, dev: m.dev } : undefined;
