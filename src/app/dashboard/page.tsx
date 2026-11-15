import { notFound } from "next/navigation";
import { getCatalog, isProtected, listAnnouncements, listRules, listUsers, siteStats } from "@/lib/db";
import { getMe } from "@/lib/me";
import { can } from "@/lib/perms";
import Dashboard from "./Dashboard";

export const metadata = { title: "Dashboard", robots: { index: false, follow: true } };

export default async function DashboardPage() {
  const me = await getMe();
  // pretend the page doesn't exist for anyone without access
  if (!me || me.blocked || !can(me.role, "dashboard")) notFound();
  const [users, stats, catalog, announcements, rules] = await Promise.all([
    listUsers(), siteStats(), getCatalog(), listAnnouncements(), listRules(),
  ]);
  return (
    <Dashboard
      selfUid={me.uid}
      announcements={announcements}
      rules={rules}
      stats={stats}
      catalog={catalog}
      users={users.map((u) => ({
        uid: u.uid, name: u.name, email: u.email, image: u.image, role: u.role, level: u.level,
        xp: u.xp, watchSec: u.watchSec, comments: u.comments, tags: u.tags, tag: u.tag, banners: u.banners,
        mutedUntil: u.mutedUntil, blocked: u.blocked, lastSeen: u.lastSeen, createdAt: u.createdAt,
        protected: isProtected(u.uid) || u.dev,
      }))}
    />
  );
}
