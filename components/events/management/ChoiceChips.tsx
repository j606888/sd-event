"use client";

import { cn } from "@/lib/utils";

/** 並排的單選按鈕：錢收到了嗎、舞蹈角色這種兩三個選項的題目 */
export function ChoiceChips<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            "min-h-12 flex-1 cursor-pointer rounded-xl border px-3 py-2 text-[15px] transition-colors",
            value === opt.value
              ? "border-ink bg-ink font-bold text-white"
              : "border-card-border bg-white font-medium text-ink hover:border-ink"
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
