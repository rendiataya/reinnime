import Link from "next/link";
import { Flame } from "lucide-react";
import { getMe } from "@/lib/me";

/** Slim streak strip at the top of home (signed-in users only). */
export default async function StreakBar() {
  const me = await getMe().catch(() => null);
  if (!me) return null;
  const n = me.streak;
  const text = !n
    ? "Mulai streak: tonton 1 episode hari ini"
    : me.streakToday
      ? `${n} hari berturut-turut nonton. Mantap!`
      : `${n} hari streak. Tonton hari ini biar nggak putus!`;
  return (
    <Link
      href="/profile"
      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:border-orange-500 ${
        n && !me.streakToday ? "border-orange-500/60 bg-orange-500/10" : "surface bordered"
      }`}
    >
      <Flame size={15} className={`shrink-0 ${n ? "fill-orange-500 text-orange-500" : "muted"}`} />
      <span className="truncate">{text}</span>
      {n > 0 && <span className="ml-auto shrink-0 font-extrabold text-orange-500">{n}🔥</span>}
    </Link>
  );
}
