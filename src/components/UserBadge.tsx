import type { Tag } from "@/lib/db";
import TagChip from "./TagChip";

/** "[DEV] Name [custom tags] [Lv 7]" — DEV tag sits left of the name, level right. */
export default function UserBadge({
  name, level, dev, tags = [], className = "",
}: { name: string; level: number; dev?: boolean; tags?: Tag[]; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
      {dev && <DevTag />}
      <span className="truncate font-semibold">{name}</span>
      {tags.map((t) => <TagChip key={t.id} tag={t} />)}
      <span className="shrink-0 rounded bg-brand-500/15 px-1.5 py-px text-[10px] font-bold text-brand-500">Lv {level}</span>
    </span>
  );
}

/** Blue gradient pill with a code icon, soft glow and a light sweep. */
export function DevTag() {
  return (
    <span
      title="Developer ReinNime"
      className="dev-tag relative inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-md bg-gradient-to-r from-blue-600 via-sky-500 to-blue-600 px-1.5 py-[2px] text-[10px] font-black uppercase leading-none tracking-wider text-white shadow-[0_0_10px_rgba(56,152,255,.55)] ring-1 ring-inset ring-white/25"
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />
      </svg>
      DEV
    </span>
  );
}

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
