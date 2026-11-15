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
  return <TagChip tag={tag} glow />;
}
