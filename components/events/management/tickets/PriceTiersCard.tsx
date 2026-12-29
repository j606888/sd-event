"use client";

import { CalendarRange, Lock, Plus, TriangleAlert, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { endOfDayFromDateInput, resolveActiveTier } from "@/lib/pricing";
import { formatTierDeadline, taipeiDateInput } from "@/lib/format-event-date";
import type { Locale } from "@/lib/locale";
import type { PriceTierDraft, UseEventFormReturn } from "@/hooks/use-event-form";

/** "YYYY-MM-DD" + n 天，一律以台北時間計算（避免執行環境時區把日期算差一天） */
function addDays(dateInput: string, days: number): string {
  const ms = new Date(`${dateInput}T00:00:00+08:00`).getTime();
  if (Number.isNaN(ms)) return "";
  return taipeiDateInput(new Date(ms + days * 86_400_000).toISOString());
}

/** "YYYY-MM-DD" → "8/01"（英文 "Aug 1"），時間軸上的短標示 */
function shortDate(dateInput: string, locale: Locale): string {
  const [, m, d] = dateInput.split("-");
  if (!m || !d) return dateInput;
  if (locale === "en") {
    // 以台北中午解讀，避免執行環境時區把日期算差一天
    const ms = new Date(`${dateInput}T12:00:00+08:00`).getTime();
    return Number.isNaN(ms) ? dateInput : formatTierDeadline(new Date(ms).toISOString(), locale);
  }
  return `${Number(m)}/${d}`;
}

/** 與伺服器同一套規則（lib/pricing.ts）算出目前生效時段，僅作顯示；沒有就是 -1 */
export function activeTierIndex(priceTiers: PriceTierDraft[]): number {
  const rows = priceTiers.map((tier, i) => ({
    id: i,
    name: tier.name,
    endsAt: endOfDayFromDateInput(tier.endsAt),
    sortOrder: i,
  }));
  return resolveActiveTier(rows, new Date())?.id ?? -1;
}

/** 每段的生效區間文字（起始日由前一段截止日推導） */
export function tierRangeLabel(
  priceTiers: PriceTierDraft[],
  index: number,
  t: ReturnType<typeof useTranslations<"tickets">>,
  locale: Locale
): string {
  const prevEndsAt = index > 0 ? priceTiers[index - 1]?.endsAt : "";
  const start =
    index === 0
      ? t("tiers.rangeFromNow")
      : prevEndsAt
        ? shortDate(addDays(prevEndsAt, 1), locale)
        : "—";
  const endsAt = priceTiers[index]?.endsAt;
  const end = endsAt
    ? shortDate(endsAt, locale)
    : index === priceTiers.length - 1
      ? t("tiers.rangeEventEnd")
      : "—";
  return t("tiers.range", { start, end });
}

/** 這個項目在此時段有沒有列價（tier 已存檔看 tierId，草稿看 tierDraftIndex） */
function hasPriceForTier(
  prices: { tierId?: number; tierDraftIndex?: number }[] | undefined,
  tier: PriceTierDraft,
  tierIndex: number
): boolean {
  return (prices ?? []).some((p) =>
    tier.id != null ? p.tierId === tier.id : p.tierDraftIndex === tierIndex
  );
}

/**
 * 票價時段卡：早鳥／一般／現場依日期自動接力，最後一段永遠生效。
 *
 * 時段是依 sortOrder 取第一個尚未截止的段（`lib/pricing.ts` 的 `resolveActiveTier`），
 * 所以**最後一段必須是唯一沒有截止日的**。舊版把它畫成一個空白的日期框，跟「忘記填」
 * 長得一模一樣；這裡改成鎖定的「到活動結束」，並在每段下方標出實際生效區間。
 */
export function PriceTiersCard({ form }: { form: UseEventFormReturn }) {
  const {
    priceTiers,
    purchaseItems,
    addPriceTier,
    seedDefaultPriceTiers,
    updatePriceTier,
    persistPriceTier,
    removePriceTier,
    openPurchaseItemEditor,
    groups,
  } = form;
  // 組合價區塊的票不各自計價（價格在區塊的價目表），不算缺價
  const comboGroupIds = new Set(
    groups
      .filter((g) => g.id != null && g.selectionMode === "multiple" && g.comboPricing)
      .map((g) => g.id!)
  );
  const t = useTranslations("tickets");
  const locale = useLocale();

  const lastIndex = priceTiers.length - 1;

  const activeIndex = activeTierIndex(priceTiers);

  /** 缺日期、或日期沒有遞增 —— 只提示不擋，這頁是即時自動儲存 */
  const warningFor = (index: number): string | null => {
    const tier = priceTiers[index];
    if (!tier) return null;
    if (index < lastIndex && !tier.endsAt) {
      return t("tiers.warnMissingDeadline");
    }
    const prevEndsAt = index > 0 ? priceTiers[index - 1]?.endsAt : "";
    if (tier.endsAt && prevEndsAt && tier.endsAt <= prevEndsAt) {
      return t("tiers.warnNotIncreasing", {
        prev: priceTiers[index - 1]?.name || t("tiers.previousTier"),
      });
    }
    return null;
  };

  /** 這一段還沒有價格的票券（會默默用基準價計費） */
  const itemsMissingPrice = (tier: PriceTierDraft, tierIndex: number) =>
    purchaseItems
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !(item.groupId != null && comboGroupIds.has(item.groupId)))
      .filter(({ item }) => !hasPriceForTier(item.prices, tier, tierIndex));

  return (
    <div className="flex flex-col gap-2 py-5 first:pt-0">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-bold text-ink">{t("tiers.title")}</h3>
        {priceTiers.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => addPriceTier()}
          >
            <Plus className="size-4" />
            <span>{t("tiers.add")}</span>
          </Button>
        )}
      </div>

      {priceTiers.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-dashed border-gray-300 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <CalendarRange className="mt-0.5 size-4 shrink-0 text-gray-400" />
            <p className="text-xs text-gray-500">
              {t("tiers.emptyHint")}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 self-start sm:self-auto"
            onClick={() => seedDefaultPriceTiers()}
          >
            {t("tiers.seedDefaults")}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs text-gray-500">
            {t("tiers.hint")}
          </p>

          <ul className="flex flex-col gap-1.5">
            {priceTiers.map((tier, i) => {
              const isLast = i === lastIndex;
              // 舊活動的最後一段可能仍帶著截止日；照原樣顯示，另外給一個修正入口
              const isLockedFallback = isLast && !tier.endsAt;
              const warning = warningFor(i);
              const missing = itemsMissingPrice(tier, i);
              const tierLabel = tier.name || t("tierN", { n: i + 1 });

              return (
                <li key={tier.id ?? `draft-${i}`} className="flex flex-col gap-1">
                  {/* 手機：日期自己一排，名稱才不會被擠到看不見 */}
                  <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <span
                      aria-hidden
                      className={`size-2 shrink-0 rounded-full ${
                        isLockedFallback
                          ? "border-2 border-brand bg-transparent"
                          : "bg-brand"
                      }`}
                    />
                    <Input
                      className="min-w-0 flex-1"
                      placeholder={t("tiers.namePlaceholder")}
                      value={tier.name}
                      onChange={(e) => updatePriceTier(i, "name", e.target.value)}
                      onBlur={() => persistPriceTier(i)}
                      aria-label={t("tiers.nameAria", { n: i + 1 })}
                    />
                    {isLockedFallback ? (
                      <span className="order-last ml-4 flex h-9 basis-[calc(100%-1rem)] items-center gap-1.5 rounded-md border border-dashed border-gray-300 px-3 text-xs text-gray-500 sm:order-none sm:ml-0 sm:w-40 sm:shrink-0 sm:basis-auto">
                        <Lock className="size-3.5 shrink-0" />
                        <span>{t("tiers.untilEventEnd")}</span>
                      </span>
                    ) : (
                      <Input
                        className="order-last ml-4 basis-[calc(100%-1rem)] sm:order-none sm:ml-0 sm:w-40 sm:shrink-0 sm:basis-auto"
                        type="date"
                        value={tier.endsAt}
                        onChange={(e) => updatePriceTier(i, "endsAt", e.target.value)}
                        onBlur={() => persistPriceTier(i)}
                        aria-label={t("tiers.deadlineAria", { tier: tierLabel })}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => removePriceTier(i)}
                      className="flex size-8 shrink-0 items-center justify-center rounded text-gray-400 hover:text-red-500"
                      aria-label={t("tiers.removeAria", { tier: tier.name || String(i + 1) })}
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-4">
                    <span className="text-xs text-gray-400">{tierRangeLabel(priceTiers, i, t, locale)}</span>
                    {i === activeIndex && (
                      <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand-strong">
                        {t("currentTier")}
                      </span>
                    )}
                    {isLast && tier.endsAt && (
                      <button
                        type="button"
                        onClick={() => {
                          updatePriceTier(i, "endsAt", "");
                          persistPriceTier(i);
                        }}
                        className="rounded text-xs font-medium text-brand-strong underline-offset-2 hover:underline"
                      >
                        {t("tiers.switchToEventEnd")}
                      </button>
                    )}
                    {warning && (
                      <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                        <TriangleAlert className="size-3.5 shrink-0" />
                        <span>{warning}</span>
                      </span>
                    )}
                  </div>

                  {missing.length > 0 && (
                    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pl-4 text-xs text-amber-700">
                      <TriangleAlert className="size-3.5 shrink-0" />
                      <span>
                        {t("tiers.missingPrices", { count: missing.length, tier: tierLabel })}
                      </span>
                      {missing.map(({ item, index }) => (
                        <button
                          key={item.id ?? `draft-${index}`}
                          type="button"
                          onClick={() => openPurchaseItemEditor(index)}
                          className="rounded font-medium underline underline-offset-2 hover:text-amber-900"
                        >
                          {item.name || t("untitled")}
                        </button>
                      ))}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
