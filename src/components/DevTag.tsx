"use client";
import { createContext, useContext } from "react";
import type { Tag } from "@/lib/db";
import { DEFAULT_DEV_TAG } from "@/lib/devtag";
import TagChip from "./TagChip";

const DevTagCtx = createContext<Tag>(DEFAULT_DEV_TAG);

/** Provides the (dashboard-editable) look of the DEV tag to every badge on the page. */
export function DevTagProvider({ tag, children }: { tag: Tag; children: React.ReactNode }) {
  return <DevTagCtx.Provider value={tag}>{children}</DevTagCtx.Provider>;
}

export default function DevTag() {
  const tag = useContext(DevTagCtx);
  return (
    <span className="rounded-md shadow-[0_0_10px_rgba(56,152,255,.45)]" style={tag.style === "shine" ? { boxShadow: `0 0 10px ${tag.bg}88` } : { boxShadow: "none" }}>
      <TagChip tag={tag} />
    </span>
  );
}
