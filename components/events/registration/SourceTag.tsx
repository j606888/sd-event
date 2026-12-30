"use client";

import { useTranslations } from "next-intl";

/** 線上報名是大多數，不用標；其他來源才標出來 */
export function SourceTag({ source }: { source?: string }) {
  const t = useTranslations("events.source.tag");
  const key =
    source === "offline" ? "offline" : source === "walk_in" ? "walkIn" : source === "guest" ? "guest" : null;
  if (!key) return null;
  return (
    <span className="shrink-0 rounded-md bg-field px-1.5 py-px text-xs font-bold text-leader">{t(key)}</span>
  );
}
