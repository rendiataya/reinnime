import type { Tag } from "@/lib/db";
import { Flame } from "lucide-react";
import TagChip from "./TagChip";
import DevTag from "./DevTag";

/** "[DEV] [custom tags] Name [Lv 7]" — all tags sit left of the name, level right. */
export default function UserBadge({
  name, level, dev, tags = [], className = "", streak = 0,
}: { name: string; level: number; dev?: boolean; tags?: Tag[]; className?: string; streak?: number }) {
  return (
    <span className={`inline-flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
      {dev && <DevTag />}
      {tags.filter((t) => !t.system).map((t) => <TagChip key={t.id} tag={t} />)}
      <span className="truncate font-semibold">{name}</span>
      <span className="shrink-0 rounded bg-brand-500/15 px-1.5 py-px text-[10px] font-bold text-brand-500">Lv {level}</span>
      {streak > 0 && <StreakChip n={streak} />}
    </span>
  );
}

export { default as DevTag } from "./DevTag";

export function Avatar({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" referrerPolicy="no-referrer" style={{ width: size, height: size }} className="surface-2 shrink-0 rounded-full object-cover" />
  ) : (
    <span
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      className="grid shrink-0 place-items-center rounded-full bg-brand-500 font-bold uppercase text-white"
    >
      {name.trim()[0] || "?"}
    </span>
  );
}

/** Small "🔥 12" chip: days in a row with watch time. */
export function StreakChip({ n, size = "sm" }: { n: number; size?: "sm" | "md" }) {
  return (
    <span
      title={`${n} hari berturut-turut nonton`}
      className={`inline-flex shrink-0 items-center gap-0.5 rounded bg-orange-500/15 font-bold text-orange-500 ${size === "md" ? "px-2 py-0.5 text-xs" : "px-1.5 py-px text-[10px]"}`}
    >
      <Flame size={size === "md" ? 13 : 11} className="fill-orange-500" />
      {n}
    </span>
  );
}
