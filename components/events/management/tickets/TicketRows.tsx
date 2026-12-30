"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { priceAt, tierRefOf, withPriceAt, type PurchaseItemDraft } from "@/lib/ticket-draft";
import { cn } from "@/lib/utils";
import { ADD_LINK, AmountInput } from "./editor-parts";

type TicketRowsProps = {
  tickets: TicketDraftsForm;
  rows: { item: PurchaseItemDraft; index: number }[];
  /** 新增的票放進哪一區；null = 沒有分區 */
  groupKey: string | null;
  /** 依組合價計價：票本身不用填價格 */
  byCombo?: boolean;
  hideAdd?: boolean;
  onMore: (index: number) => void;
};

/** 直接在列上改票名與每一段的價格；其他設定在「更多」 */
export function TicketRows({ tickets, rows, groupKey, byCombo = false, hideAdd = false, onMore }: TicketRowsProps) {
  const t = useTranslations("tickets");
  const { priceTiers } = tickets.drafts;
  const tierNames = priceTiers.map((tier, i) => tier.name || t("tierN", { n: i + 1 }));
  const labels = byCombo ? [] : priceTiers.length > 0 ? tierNames : [t("view.price")];
  // 段數不固定，用 inline style 給欄寬；手機改成票名一排、價格一排
  const columns = { "--cols": `minmax(0,1fr) repeat(${labels.length}, minmax(0, 8.25rem)) 3.5rem` } as React.CSSProperties;
  const grid = "sm:grid sm:grid-cols-(--cols) sm:items-center sm:gap-2.5";

  return (
    <div className="flex flex-col gap-2.5" style={columns}>
      {rows.length > 0 && (
        <div className={cn("hidden px-0.5 text-[13px] font-semibold text-muted-ink", grid)} aria-hidden>
          <span>{t("edit.ticketName")}</span>
          {labels.map((label, i) => (
            <span key={i} className="break-words">
              {label}
            </span>
          ))}
        </div>
      )}
      {rows.length === 0 && <p className="text-sm text-muted-ink">{t("groups.emptyGroup")}</p>}
      <ul className="flex flex-col gap-4 sm:gap-2.5">
        {rows.map(({ item, index }) => {
          const name = item.name || t("untitledTicket");
          const more = (className: string) => (
            <button
              type="button"
              onClick={() => onMore(index)}
              aria-label={t("item.moreAria", { name })}
              className={cn(
                "h-11 shrink-0 cursor-pointer rounded-lg text-[15px] font-semibold text-brand-strong hover:bg-brand-soft",
                className
              )}
            >
              {t("edit.more")}
            </button>
          );
          return (
            <li key={item.id ?? `draft-${index}`} className={cn("flex flex-col gap-2", grid)}>
              <div className="flex min-w-0 items-center gap-2">
                <Input
                  aria-label={t("edit.ticketName")}
                  placeholder={t("edit.ticketNamePlaceholder")}
                  value={item.name}
                  onChange={(e) => tickets.patchItem(index, { name: e.target.value })}
                  className={cn("h-11 min-w-0 flex-1 text-[15px]", item.hidden && "text-muted-ink")}
                />
                {item.hidden && <span className="shrink-0 text-[13px] text-muted-ink">{t("view.hidden")}</span>}
                {more("px-3 sm:hidden")}
              </div>
              {labels.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:contents">
                  {labels.map((label, i) => {
                    const price = priceTiers.length > 0 ? priceAt(item.prices, priceTiers, i) : undefined;
                    const aria = t("edit.priceAria", { ticket: name, tier: label });
                    return (
                      <div key={i} className="flex min-w-0 flex-col gap-1">
                        <span className="truncate text-[13px] text-muted-ink sm:hidden" aria-hidden>
                          {label}
                        </span>
                        {price?.available === false ? (
                          <button
                            type="button"
                            onClick={() => onMore(index)}
                            aria-label={`${aria} ${t("view.notOnSale")}`}
                            className="h-11 cursor-pointer rounded-md border border-dashed border-gray-300 px-3 text-left text-sm text-muted-ink hover:border-ink"
                          >
                            {t("view.notOnSale")}
                          </button>
                        ) : (
                          <AmountInput
                            aria-label={aria}
                            value={priceTiers.length > 0 ? price?.amount : item.amount}
                            onChange={(amount) =>
                              tickets.patchItem(
                                index,
                                priceTiers.length === 0
                                  ? { amount }
                                  : {
                                      prices: withPriceAt(
                                        item.prices,
                                        priceTiers,
                                        i,
                                        amount == null ? null : { ...tierRefOf(priceTiers, i), amount }
                                      ),
                                    }
                              )
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {more("hidden sm:block")}
            </li>
          );
        })}
      </ul>
      {!hideAdd && (
        <button type="button" onClick={() => tickets.addItem(groupKey)} className={ADD_LINK}>
          <Plus className="size-4" aria-hidden />
          <span>{t("groups.addTicket")}</span>
        </button>
      )}
    </div>
  );
}
