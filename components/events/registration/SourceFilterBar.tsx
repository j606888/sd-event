"use client";

import { useTranslations } from "next-intl";
import { SOURCE_FILTERS, type SourceFilter } from "@/lib/registration-list-filters";
import { cn } from "@/lib/utils";

type SourceFilterBarProps = {
  value: SourceFilter;
  onChange: (source: SourceFilter) => void;
  /** 各來源的數量；還沒載入時只顯示名稱 */
  counts: Record<SourceFilter, number> | null;
};

/** 全部／線上／線下／邀請：報名狀況與驗票入場共用同一排 */
export function SourceFilterBar({ value, onChange, counts }: SourceFilterBarProps) {
  const t = useTranslations("events.source");
  return (
    <div className="grid grid-cols-4 gap-2" role="group" aria-label={t("aria")}>
      {SOURCE_FILTERS.map((source) => {
        const active = value === source;
        return (
          <button
            key={source}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(source)}
            className={cn(
              "flex h-11 cursor-pointer items-center justify-center gap-1 rounded-full border px-1 text-[15px] transition-colors",
              active
                ? "border-ink bg-ink font-bold text-white"
                : "border-card-border bg-white font-medium text-ink hover:border-ink"
            )}
          >
            <span>{t(`filter.${source}`)}</span>
            {counts && <span className="tabular-nums">{counts[source]}</span>}
          </button>
        );
      })}
    </div>
  );
}
