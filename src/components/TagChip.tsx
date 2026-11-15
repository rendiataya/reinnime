import { Code, Crown, Flame, Gamepad2, Gem, Heart, Music, Shield, Sparkles, Star, Zap, type LucideIcon } from "lucide-react";
import type { Banner, Tag } from "@/lib/db";

export const TAG_ICONS: Record<string, LucideIcon> = {
  star: Star, crown: Crown, shield: Shield, zap: Zap, heart: Heart, flame: Flame,
  sparkles: Sparkles, gem: Gem, code: Code, music: Music, gamepad: Gamepad2,
};

/** Renders a custom tag created in the dashboard. */
export default function TagChip({ tag, glow }: { tag: Tag; glow?: boolean }) {
  const Icon = tag.icon ? TAG_ICONS[tag.icon] : undefined;
  const two = tag.bg2 || tag.bg;
  const base: React.CSSProperties =
    tag.style === "outline"
      ? { color: tag.color, boxShadow: `inset 0 0 0 1.5px ${tag.bg}`, background: "transparent" }
      : tag.style === "gradient" || tag.style === "shine"
        ? { color: tag.color, backgroundImage: `linear-gradient(90deg, ${tag.bg}, ${two}, ${tag.bg})`, backgroundSize: "200% 100%" }
        : tag.style === "glow"
          ? { color: tag.color, background: tag.bg, boxShadow: `0 0 10px ${tag.bg}` }
          : { color: tag.color, background: tag.bg };
  // optional soft glow hugging the chip itself (used by the DEV tag)
  const style: React.CSSProperties =
    glow && tag.style !== "glow" && tag.style !== "outline" ? { ...base, boxShadow: `0 0 8px ${tag.bg}99` } : base;
  return (
    <span
      title={tag.label}
      style={style}
      className={`relative inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-md px-1.5 py-[2px] text-[10px] font-extrabold uppercase leading-none tracking-wide ${
        tag.style === "shine" ? "dev-tag" : tag.style === "gradient" ? "tag-flow" : ""
      }`}
    >
      {Icon && <Icon size={10} strokeWidth={3} />}
      {tag.label}
    </span>
  );
}

/** CSS background for a banner (gradient or uploaded image). */
export function bannerStyle(b?: Banner): React.CSSProperties | undefined {
  if (!b) return undefined;
  const bg = b.kind === "image" && b.image
    ? `url("${b.image}") center / cover no-repeat`
    : `linear-gradient(${b.angle}deg, ${b.colors.join(", ")})`;
  return { background: bg };
}

/** Banner background layer + readability overlay; place inside a `relative` container. */
export function BannerLayer({ banner, extraDim = 0 }: { banner?: Banner; extraDim?: number }) {
  if (!banner) return null;
  return (
    <>
      <div aria-hidden className="absolute inset-0" style={bannerStyle(banner)} />
      <div aria-hidden className="absolute inset-0 bg-black" style={{ opacity: Math.min(0.85, (banner.dim || 0) + extraDim) }} />
    </>
  );
}
