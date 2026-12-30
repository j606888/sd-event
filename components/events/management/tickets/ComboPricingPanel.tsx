"use client";

import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { priceAt, tierRefOf, withPriceAt, type PurchaseItemGroupDraft } from "@/lib/ticket-draft";
import { AmountInput } from "./editor-parts";

/**
 * 可複選區塊的「組合價」：開關 + 「選 N 項 = 多少錢」價目表（每個時段各一欄）
 * + 每列的顯示名稱與附贈票。計價規則見 lib/combo-pricing.ts。
 */
export function ComboPricingPanel({
  tickets,
  group,
  index,
  itemCount,
  giftCandidates,
}: {
  tickets: TicketDraftsForm;
  group: PurchaseItemGroupDraft;
  index: number;
  /** 本區塊在報名表上看得到的票數 */
  itemCount: number;
  /** 可當附贈的票：其他區塊、已儲存、未隱藏 */
  giftCandidates: { id: number; name: string }[];
}) {
  const t = useTranslations("tickets.groups.combo");
  const tTickets = useTranslations("tickets");
  const { priceTiers } = tickets.drafts;
  const on = group.comboPricing === true;
  const disabled = !on && itemCount === 0;
  const columns =
    priceTiers.length > 0
      ? priceTiers.map((tier, i) => tier.name || tTickets("tierN", { n: i + 1 }))
      : [t("priceLabel")];

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-paper p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold text-ink">{t("title")}</span>
          <span className="text-[13px] leading-relaxed text-muted-ink">
            {itemCount === 0 ? t("needsItems") : t("description")}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t("toggleAria")}
          disabled={disabled}
          onClick={() => tickets.patchGroup(index, { comboPricing: !on })}
          className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            on ? "justify-end bg-brand-strong" : "justify-start bg-gray-300"
          }`}
        >
          <span className="block size-6 rounded-full bg-white shadow-sm" />
        </button>
      </div>

      {on && itemCount > 0 && (
        <>
          <ul className="flex flex-col gap-3">
            {Array.from({ length: itemCount }, (_, i) => {
              const count = i + 1;
              const row = group.combos?.find((c) => c.count === count);
              const id = `combo-${index}-${count}`;
              return (
                <li
                  key={count}
                  className="flex flex-col gap-2 rounded-lg bg-white p-3 sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:items-start sm:gap-x-3"
                >
                  <span className="pt-2 text-sm font-semibold text-ink">
                    {count === itemCount && count > 1 ? t("rowLabelAll", { count }) : t("rowLabel", { count })}
                  </span>
                  <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                      {columns.map((label, tier) => {
                        const value =
                          priceTiers.length > 0 ? priceAt(row?.prices, priceTiers, tier)?.amount : row?.amount;
                        return (
                          <div key={tier} className="flex min-w-0 flex-col gap-1 sm:w-32">
                            <label htmlFor={`${id}-${tier}`} className="text-[13px] break-words text-muted-ink">
                              {label}
                            </label>
                            <AmountInput
                              id={`${id}-${tier}`}
                              value={value}
                              onChange={(amount) =>
                                tickets.patchCombo(
                                  index,
                                  count,
                                  priceTiers.length === 0
                                    ? { amount }
                                    : {
                                        prices: withPriceAt(
                                          row?.prices,
                                          priceTiers,
                                          tier,
                                          amount == null ? null : { ...tierRefOf(priceTiers, tier), amount }
                                        ),
                                      }
                                )
                              }
                            />
                            {value != null && count > 1 && (
                              <span className="text-xs text-muted-ink">
                                {t("avg", { amount: String(Math.round(value / count)) })}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <div className="flex min-w-[10rem] flex-1 flex-col gap-1">
                        <label htmlFor={`${id}-title`} className="text-[13px] text-muted-ink">
                          {t("nameLabel")}
                        </label>
                        <Input
                          id={`${id}-title`}
                          placeholder={t("namePlaceholder")}
                          value={row?.title ?? ""}
                          onChange={(e) => tickets.patchCombo(index, count, { title: e.target.value || null })}
                          className="h-11"
                        />
                      </div>
                      {giftCandidates.length > 0 && (
                        <div className="flex min-w-[10rem] flex-1 flex-col gap-1">
                          <label htmlFor={`${id}-gift`} className="text-[13px] text-muted-ink">
                            {t("giftLabel")}
                          </label>
                          <select
                            id={`${id}-gift`}
                            className="h-11 rounded-md border-0 bg-field px-2 text-sm text-ink"
                            value={row?.giftItemId ?? ""}
                            onChange={(e) =>
                              tickets.patchCombo(index, count, {
                                giftItemId: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                          >
                            <option value="">{t("giftNone")}</option>
                            {giftCandidates.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] leading-relaxed text-muted-ink">{t("hint")}</p>
        </>
      )}
    </div>
  );
}
