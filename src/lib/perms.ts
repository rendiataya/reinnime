/**
 * Role → permission map. DEV has everything. ADMIN exists as a role that can be assigned
 * in the dashboard, but has no permissions yet — add them here when needed.
 */
export const PERMS = ["dashboard", "moderate", "roles", "tags", "banners", "gift", "announce", "rewards"] as const;
export type Perm = (typeof PERMS)[number];

const ROLE_PERMS: Record<string, readonly Perm[]> = {
  dev: PERMS,
  admin: [],
  user: [],
};

export const can = (role: string | undefined, perm: Perm) => !!role && (ROLE_PERMS[role] || []).includes(perm);

export const MUTE_OPTIONS = [
  { min: 5, label: "5 menit" },
  { min: 10, label: "10 menit" },
  { min: 30, label: "30 menit" },
  { min: 60, label: "1 jam" },
  { min: 180, label: "3 jam" },
  { min: 720, label: "12 jam" },
  { min: 1440, label: "1 hari" },
  { min: 4320, label: "3 hari" },
  { min: 10080, label: "7 hari" },
  { min: 43200, label: "30 hari" },
];

export function untilText(ms: number) {
  const left = ms - Date.now();
  if (left <= 0) return "";
  const m = Math.ceil(left / 60000);
  if (m < 60) return `${m} menit`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} jam`;
  return `${Math.round(h / 24)} hari`;
}
