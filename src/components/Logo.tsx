import { useId } from "react";

/**
 * ReinNime "Play Badge" logo (concept 01). The gradient uses the accent CSS variables,
 * so it follows the theme color the user picks in Settings.
 */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`lg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-400)" />
          <stop offset="1" stopColor="var(--color-brand-600)" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="26" fill={`url(#lg${id})`} />
      <rect x="4" y="4" width="92" height="46" rx="26" fill="#fff" opacity="0.08" />
      <path d="M38 30 L72 50 L38 70 Z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
      <path
        d="M77 14 C78 21 79 22 86 23 C79 24 78 25 77 32 C76 25 75 24 68 23 C75 22 76 21 77 14 Z"
        fill="#fff"
      />
    </svg>
  );
}

export default function Logo({ size = 32, wordmark = true, className = "" }: { size?: number; wordmark?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      {wordmark && (
        <span className="font-extrabold tracking-tight" style={{ fontSize: size * 0.58 }}>
          Rein<span className="text-brand-500">Nime</span>
        </span>
      )}
    </span>
  );
}
