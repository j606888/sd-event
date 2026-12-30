import type { useTranslations } from "next-intl";
import { formatTierDeadline, taipeiDateInput } from "@/lib/format-event-date";
import type { Locale } from "@/lib/locale";
import { endOfDayFromDateInput, resolveActiveTier } from "@/lib/pricing";
import type { PriceTierDraft, PurchaseItemGroupDraft } from "@/lib/ticket-draft";

/** "YYYY-MM-DD" + n 天，一律以台北時間計算（避免執行環境時區把日期算差一天） */
function addDays(dateInput: string, days: number): string {
  const ms = new Date(`${dateInput}T00:00:00+08:00`).getTime();
  if (Number.isNaN(ms)) return "";
  return taipeiDateInput(new Date(ms + days * 86_400_000).toISOString());
}

/** "YYYY-MM-DD" → "8/1"（英文 "Aug 1"） */
export function shortDate(dateInput: string, locale: Locale): string {
  const [, m, d] = dateInput.split("-");
  if (!m || !d) return dateInput;
  if (locale === "en") {
    // 以台北中午解讀，避免執行環境時區把日期算差一天
    const ms = new Date(`${dateInput}T12:00:00+08:00`).getTime();
    return Number.isNaN(ms) ? dateInput : formatTierDeadline(new Date(ms).toISOString(), locale);
  }
  return `${Number(m)}/${Number(d)}`;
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

/** 這一段什麼時候的價格：「現在的價格」「3/1 起」「已結束」 */
export function tierWhen(
  priceTiers: PriceTierDraft[],
  index: number,
  activeIndex: number,
  t: ReturnType<typeof useTranslations<"tickets">>,
  locale: Locale
): string {
  if (index === activeIndex) return t("view.priceNow");
  if (activeIndex < 0 || index < activeIndex) return t("view.tierEnded");
  const prevEndsAt = priceTiers[index - 1]?.endsAt;
  return prevEndsAt ? t("view.tierFrom", { date: shortDate(addDays(prevEndsAt, 1), locale) }) : "";
}

/**
 * 區塊的選擇規則：`selectionMode`（single/multiple）× `required` 兩個欄位合成一個決定，
 * 語意與 `lib/registration-pricing.ts` 的 `validateGroupSelection()` 四個分支一一對應。
 */
export const RULE_OPTIONS = ["singleRequired", "singleOptional", "multipleRequired", "multipleOptional"] as const;
export type RuleKey = (typeof RULE_OPTIONS)[number];

export const ruleKeyOf = (group: PurchaseItemGroupDraft): RuleKey =>
  `${group.selectionMode}${group.required ? "Required" : "Optional"}`;

export const parseRuleKey = (key: RuleKey): Pick<PurchaseItemGroupDraft, "selectionMode" | "required"> => ({
  selectionMode: key.startsWith("multiple") ? "multiple" : "single",
  required: key.endsWith("Required"),
});

export const money = (amount: number) => `$${amount.toLocaleString()}`;
