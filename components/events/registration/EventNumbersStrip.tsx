"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useEventStats } from "@/hooks/use-event-stats";
import { checkInSummary, paymentSummary } from "@/lib/event-stats-summary";
import { Skeleton } from "@/components/ui/skeleton";
import { RoleRatioBar } from "@/components/events/RoleRatioBar";
import { cn } from "@/lib/utils";
import { richText } from "@/lib/rich-text";

type EventNumbersStripProps = {
  eventId: string;
};

const money = (n: number) => `NT$ ${n.toLocaleString()}`;

// 會變動的數字要是元素裡唯一的字串：跟其他節點並排的話，頁面被 Google 翻譯後
// React 改到的是已被換掉的舊文字節點，畫面上的數字會停在翻譯當下。

// 這裡只放數字、不能按：要按的都在下面的名單工具列，兩者才分得開。
// 手機只留報名人數；入場看「驗票入場」，金額看「統計」。
const CELL = "flex-col gap-1 bg-white px-4 py-3";
const LABEL = "text-xs text-muted-ink";
const NUMBER = "font-display text-2xl font-bold leading-none tabular-nums";

// events.units.* 的數字與單位標籤：各自一個元素
const num = (chunks: ReactNode) => <span>{richText(chunks)}</span>;
const mutedUnit = (chunks: ReactNode) => (
  <span className="text-sm font-medium text-muted-ink">{richText(chunks)}</span>
);

/**
 * 報名者頁最上方的一排數字：不用切到統計分頁就知道來了多少人、還有幾筆款要對。
 * 驗票人員的 stats 回應不含金額，所以只會出現前兩格。
 */
export function EventNumbersStrip({ eventId }: EventNumbersStripProps) {
  const { data, isLoading } = useEventStats(eventId);
  const t = useTranslations("events");
  const tPayment = useTranslations("enums.paymentStatus");

  if (isLoading) {
    return <Skeleton className="h-14 rounded-2xl sm:h-[92px]" />;
  }
  if (!data) return null;

  const { roleCounts, totalAttendees, checkedInCount, paymentAmountTotals, paymentCounts, refundedAmount = 0 } = data;
  const checkIn = checkInSummary(totalAttendees, checkedInCount);
  const payments =
    paymentAmountTotals && paymentCounts
      ? paymentSummary(paymentAmountTotals, paymentCounts)
      : null;
  const reported = payments?.rows.find((row) => row.key === "reported");
  const headcount = t.rich("units.people", { count: totalAttendees, num, unit: mutedUnit });

  return (
    <>
      <div className="flex items-center gap-4 sm:hidden">
        <div className="flex shrink-0 flex-col gap-1.5">
          <span className={LABEL}>{t("strip.headcount")}</span>
          <span className={cn(NUMBER, "text-ink")}>{headcount}</span>
        </div>
        <div className="min-w-0 flex-1">
          <RoleRatioBar counts={roleCounts} />
        </div>
      </div>

      {/* 一張卡分格；格線是 gap 露出來的底色，兩欄四欄都對得齊 */}
      <div
        className={cn(
          "hidden gap-px overflow-hidden rounded-2xl border border-card-border bg-hairline sm:grid sm:grid-cols-2",
          payments && "lg:grid-cols-4"
        )}
      >
        <div className={cn(CELL, "flex")}>
          <span className={LABEL}>{t("strip.headcount")}</span>
          <span className={cn(NUMBER, "text-ink")}>{headcount}</span>
          <span className={LABEL}>
            {[
              `Leader ${roleCounts.Leader}`,
              `Follower ${roleCounts.Follower}`,
              roleCounts["Not sure"] > 0 ? t("strip.notSure", { count: roleCounts["Not sure"] }) : null,
            ]
              .filter(Boolean)
              .join(" ・ ")}
          </span>
        </div>

        <div className={cn(CELL, "flex")}>
          <span className={LABEL}>{t("strip.checkedIn")}</span>
          <span className={cn(NUMBER, "text-ink")}>
            {t.rich("units.ofTotalPeople", {
              count: checkIn.entered,
              total: totalAttendees,
              num,
              unit: mutedUnit,
            })}
          </span>
          <span className={LABEL}>{t("strip.notCheckedInRemaining", { count: checkIn.notEntered })}</span>
        </div>

        {payments && reported && (
          <>
            <div className={cn(CELL, "flex")}>
              <span className={LABEL}>{tPayment("reported")}</span>
              <span className={cn(NUMBER, reported.count > 0 ? "text-butter-ink" : "text-muted-ink")}>
                {t.rich("units.registrations", { count: reported.count, num, unit: mutedUnit })}
              </span>
              <span className={LABEL}>
                {reported.count > 0
                  ? t("strip.toVerify", { amount: money(reported.amount) })
                  : t("strip.allVerified")}
              </span>
            </div>

            <div className={cn(CELL, "flex")}>
              <span className={LABEL}>{t("strip.collected")}</span>
              <span className={cn(NUMBER, "text-ink")}>{money(payments.collected)}</span>
              <span className={LABEL}>
                {refundedAmount > 0
                  ? t("strip.refundedExcluded", { amount: money(refundedAmount) })
                  : t("strip.expectedTotal", { amount: money(payments.expectedTotal) })}
              </span>
            </div>
          </>
        )}
      </div>
    </>
  );
}
