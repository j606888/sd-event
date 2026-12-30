"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** 邀請名單不用付款，所以跟付款狀況放同一排：一次只會看其中一種 */
const VIEWS = ["all", "reported", "pending", "confirmed", "guest"] as const;
export type RegistrationView = (typeof VIEWS)[number];

type RegistrationViewTabsProps = {
  /** null＝目前的付款條件不在這排（已拒絕、已退款，從「篩選」選的） */
  value: RegistrationView | null;
  onChange: (view: RegistrationView) => void;
  /** 驗票人員拿不到付款筆數，沒給的就只顯示名稱 */
  counts: Partial<Record<RegistrationView, number>>;
  className?: string;
};

/** 報名狀況唯一的一排切換。灰底凹槽＝切換看什麼，跟白底或主色的按鈕分得開。 */
export function RegistrationViewTabs({ value, onChange, counts, className }: RegistrationViewTabsProps) {
  const t = useTranslations("events.registrations");
  return (
    <div
      role="group"
      aria-label={t("paymentCellsAria")}
      className={cn("flex shrink-0 gap-0.5 rounded-xl bg-hairline p-1", className)}
    >
      {VIEWS.map((view) => {
        const active = value === view;
        const count = counts[view];
        return (
          <button
            key={view}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(view)}
            className={cn(
              "flex min-h-12 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-lg px-0.5 transition-colors @xl:min-h-10 @xl:flex-row @xl:gap-1.5 @xl:px-3.5",
              active ? "bg-white font-bold text-ink shadow-sm" : "font-medium text-muted-ink hover:text-ink"
            )}
          >
            <span className="text-center text-[13px] leading-tight @xl:text-sm @xl:whitespace-nowrap">
              {t(`paymentCells.${view}`)}
            </span>
            {count != null && (
              <span
                className={cn(
                  "font-display text-base leading-tight font-bold tabular-nums @xl:text-sm",
                  view === "reported" && count > 0 ? "text-butter-ink" : "text-ink"
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
