import "server-only";
import { cache } from "react";
import { auth } from "@/auth";
import { loadMe, type Profile } from "@/lib/db";
import { can, PERMS, type Perm } from "@/lib/perms";

/** Current user (session + stored profile), memoized per request. */
export const getMe = cache(async (): Promise<(Profile & { email: string }) | null> => {
  const s = await auth();
  const email = s?.user?.email;
  if (!email) return null;
  const p = await loadMe(email, { name: s.user?.name, image: s.user?.image }).catch(() => null);
  return p ? { ...p, email } : null;
});

export type PublicMe = {
  uid: string;
  name: string;
  image?: string;
  level: number;
  dev: boolean;
  role: string;
  perms: Perm[];
  mutedUntil: number;
  blocked: boolean;
};

/** Shape that is safe to pass to client components (no email). */
export const publicMe = (m: Awaited<ReturnType<typeof getMe>>): PublicMe | undefined =>
  m
    ? {
        uid: m.uid,
        name: m.name,
        image: m.image,
        level: m.level,
        dev: m.dev,
        role: m.role,
        perms: PERMS.filter((p) => can(m.role, p)),
        mutedUntil: m.mutedUntil,
        blocked: m.blocked,
      }
    : undefined;
