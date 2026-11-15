import type { Tag } from "@/lib/db";

/**
 * The DEV tag is a *system* tag: its look and label can be edited in the dashboard,
 * but it can only be given/removed from code (`npm run tag`), because holding it is
 * what grants DEV access.
 */
export const DEV_TAG_ID = "dev";

export const DEFAULT_DEV_TAG: Tag = {
  id: DEV_TAG_ID,
  label: "DEV",
  color: "#ffffff",
  bg: "#2563eb",
  bg2: "#0ea5e9",
  style: "shine",
  icon: "code",
  system: true,
};
