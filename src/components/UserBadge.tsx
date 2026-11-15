import type { Tag } from "@/lib/db";
import TagChip from "./TagChip";
import DevTag from "./DevTag";

/** "[DEV] [custom tags] Name [Lv 7]" — all tags sit left of the name, level right. */
export default function UserBadge({
  name, level, dev, tags = [], className = "",
}: { name: string; level: number; dev?: boolean; tags?: Tag[]; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
      {dev && <DevTag />}
      {tags.filter((t) => !t.system).map((t) => <TagChip key={t.id} tag={t} />)}
      <span className="truncate font-semibold">{name}</span>
      <span className="shrink-0 rounded bg-brand-500/15 px-1.5 py-px text-[10px] font-bold text-brand-500">Lv {level}</span>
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
