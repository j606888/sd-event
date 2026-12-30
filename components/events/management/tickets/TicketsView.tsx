"use client";

import { useState } from "react";
import { Check, Eye, ListChecks, Pencil, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import type { Location } from "@/hooks/use-event-form";
import { formatSessionDay, formatSessionTimeRange } from "@/lib/format-event-date";
import type { Locale } from "@/lib/locale";
import {
  groupKeyOf,
  itemGroupKey,
  priceAt,
  type PurchaseItemDraft,
  type PurchaseItemGroupDraft,
  type TicketDrafts,
} from "@/lib/ticket-draft";
import { cn } from "@/lib/utils";
import { RegistrationPreview } from "./RegistrationPreview";
import { activeTierIndex, money, ruleKeyOf, shortDate, tierWhen } from "./tier-view";

type TicketsViewProps = {
  tickets: TicketDrafts;
  locations: Location[];
  allowMultiple: boolean;
  readOnly: boolean;
  onEdit: () => void;
  onWizard: () => void;
};

/** 表格與手機卡片共用的一列：票券，或組合價的「選 N 項」 */
type Row = {
  key: string;
  name: string;
  notes: string[];
  muted: boolean;
  /** 每一段的價格文字；組合價裡的票沒有自己的價格 */
  prices: string[] | null;
  sold: number | null;
};

const CARD = "surface-card overflow-hidden";
const HEADING = "font-display text-base font-bold text-ink";

/** 票券分頁的預設畫面：現在賣哪些票、哪些能一起買、報名者看到什麼。只能看，要改按「編輯票券」。 */
export function TicketsView({ tickets, locations, allowMultiple, readOnly, onEdit, onWizard }: TicketsViewProps) {
  const { purchaseItems, priceTiers, groups, groupExclusions, coupons } = tickets;
  const t = useTranslations("tickets");
  const tRules = useTranslations("tickets.view.rules");
  const tEvents = useTranslations("events");
  const locale = useLocale() as Locale;
  const [previewOpen, setPreviewOpen] = useState(false);

  const activeIndex = activeTierIndex(priceTiers);
  const activeTier = priceTiers[activeIndex];
  const columns =
    priceTiers.length > 0
      ? priceTiers.map((tier, i) => ({
          name: tier.name || t("tierN", { n: i + 1 }),
          when: tierWhen(priceTiers, i, activeIndex, t, locale),
          now: i === activeIndex,
        }))
      : [{ name: t("view.price"), when: "", now: true }];

  const itemPrices = (item: PurchaseItemDraft) =>
    priceTiers.length === 0
      ? [money(item.amount ?? 0)]
      : priceTiers.map((_, i) => {
          const price = priceAt(item.prices, priceTiers, i);
          return price?.available === false ? t("view.notOnSale") : money(price?.amount ?? item.amount ?? 0);
        });

  const itemRow = (item: PurchaseItemDraft, byCombo: boolean): Row => ({
    key: `item-${item.id}`,
    name: item.name || t("untitledTicket"),
    notes: [
      item.description ?? "",
      item.startAt && item.endAt
        ? `${formatSessionDay(item.startAt, locale)} ${formatSessionTimeRange(item.startAt, item.endAt)}`
        : "",
      locations.find((l) => l.id === item.locationId)?.name ?? "",
      (item.seatCount ?? 1) > 1 ? t("item.bundle", { count: item.seatCount ?? 1 }) : "",
      item.hidden ? t("view.hidden") : "",
    ].filter(Boolean),
    muted: item.hidden === true,
    prices: byCombo ? null : itemPrices(item),
    sold: item.soldTickets ?? 0,
  });

  const comboRows = (group: PurchaseItemGroupDraft, itemCount: number): Row[] =>
    (group.combos ?? [])
      .filter((c) => c.count <= itemCount)
      .map((c) => {
        const gift = purchaseItems.find((i) => i.id != null && i.id === c.giftItemId)?.name;
        const label = t("groups.combo.rowLabel", { count: c.count });
        return {
          key: `combo-${c.count}`,
          name: c.title ? `${c.title}（${label}）` : label,
          notes: gift ? [t("view.comboGift", { item: gift })] : [],
          muted: false,
          prices:
            priceTiers.length === 0
              ? [money(c.amount ?? 0)]
              : priceTiers.map((_, i) => money(priceAt(c.prices, priceTiers, i)?.amount ?? c.amount ?? 0)),
          sold: null,
        };
      });

  const sections = groups.map((group, i) => {
    const key = groupKeyOf(group, i);
    const items = purchaseItems.filter((item) => itemGroupKey(item) === key);
    const byCombo = group.selectionMode === "multiple" && group.comboPricing === true;
    const onSale = items.filter((item) => !item.hidden);
    return {
      key,
      title: group.title || t("untitledGroup"),
      hint: tRules(ruleKeyOf(group)),
      warn: false,
      selling: onSale.length > 0,
      rows: [...(byCombo ? comboRows(group, onSale.length) : []), ...items.map((item) => itemRow(item, byCombo))],
    };
  });
  const ungrouped = purchaseItems.filter((item) => itemGroupKey(item) === null);
  if (ungrouped.length > 0) {
    const flat = groups.length === 0;
    sections.push({
      key: "ungrouped",
      title: flat ? t("view.allTickets") : t("groups.ungroupedTitle"),
      hint: flat ? t(allowMultiple ? "view.flatMultiple" : "view.flatSingle") : t("groups.ungroupedHint"),
      warn: !flat,
      selling: false,
      rows: ungrouped.map((item) => itemRow(item, false)),
    });
  }

  // 每兩區說一次能不能一起買；沒有在賣票的區塊不用列。不能的排後面
  const selling = sections.filter((s) => s.selling);
  const pairs = selling
    .flatMap((a, i) =>
      selling.slice(i + 1).map((b) => ({
        key: `${a.key}|${b.key}`,
        a: a.title,
        b: b.title,
        ok: !groupExclusions.some((pair) => pair.includes(a.key) && pair.includes(b.key)),
      }))
    )
    .sort((x, y) => Number(y.ok) - Number(x.ok));

  const editButton = (className?: string) => (
    <Button
      type="button"
      onClick={onEdit}
      disabled={readOnly}
      title={readOnly ? tEvents("readOnly") : undefined}
      className={cn("h-12 w-full gap-2 rounded-xl text-[15px] font-bold", className)}
    >
      <Pencil className="size-4" aria-hidden />
      <span>{t("view.edit")}</span>
    </Button>
  );

  if (purchaseItems.length === 0) {
    return (
      <div className="surface-card flex flex-col items-center gap-4 px-6 py-12 text-center">
        <ListChecks className="size-8 text-muted-ink" aria-hidden />
        <div>
          <h2 className="font-display text-lg font-bold text-ink">{t("view.emptyTitle")}</h2>
          <p className="mt-1 text-[15px] text-muted-ink">{t("view.emptyHint")}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Button type="button" onClick={onWizard} disabled={readOnly} className="h-12 rounded-xl px-6 text-[15px] font-bold">
            {t("view.emptyWizard")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onEdit}
            disabled={readOnly}
            className="h-12 rounded-xl bg-white px-6 text-[15px] font-semibold"
          >
            {t("view.emptyManual")}
          </Button>
        </div>
      </div>
    );
  }

  const preview = (
    // 票券換了就重來，不留著已經不存在的選取
    <RegistrationPreview
      key={purchaseItems.map((item) => item.id).join()}
      tickets={tickets}
      locations={locations}
      allowMultiple={allowMultiple}
    />
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-6">
      {editButton("lg:hidden")}

      <div className="@container flex min-w-0 flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:min-h-12">
          <h2 className="font-display text-xl font-bold text-ink">{t("view.title")}</h2>
          {activeTier && (
            <span className="rounded-full bg-butter-soft px-3 py-1 text-[13px] font-bold text-butter-ink">
              {activeTier.endsAt
                ? t("view.nowUntil", { tier: activeTier.name, date: shortDate(activeTier.endsAt, locale) })
                : t("view.nowTier", { tier: activeTier.name })}
            </span>
          )}
        </div>

        {sections.map((section) => (
          <section key={section.key} className={CARD}>
            <div className="flex flex-col gap-x-3 px-4 py-3.5 @2xl:flex-row @2xl:items-baseline @2xl:px-5">
              <h3 className={cn(HEADING, "min-w-0 break-words")}>{section.title}</h3>
              <p className={cn("text-sm", section.warn ? "text-amber-700" : "text-muted-ink")}>{section.hint}</p>
            </div>
            {section.rows.length === 0 ? (
              <p className="border-t border-hairline px-4 py-4 text-sm text-muted-ink @2xl:px-5">
                {t("groups.emptyGroup")}
              </p>
            ) : (
              <>
                <div className="hidden overflow-x-auto @2xl:block">
                  <table className="w-full table-fixed border-t border-hairline text-right tabular-nums">
                    <thead className="text-[13px] font-semibold text-muted-ink">
                      <tr>
                        <th scope="col" className="min-w-40 py-2.5 pr-3 pl-5 text-left align-bottom font-semibold">
                          {t("view.ticket")}
                        </th>
                        {columns.map((col, i) => (
                          <th
                            key={i}
                            scope="col"
                            className={cn(
                              "w-32 px-3 py-2.5 align-bottom font-semibold",
                              col.now && "bg-butter-soft text-butter-ink"
                            )}
                          >
                            <span className="block break-words">{col.name}</span>
                            {col.when && <span className="block">{col.when}</span>}
                          </th>
                        ))}
                        <th scope="col" className="w-24 py-2.5 pr-5 pl-3 align-bottom font-semibold">
                          {t("view.sold")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {section.rows.map((row) => (
                        <tr key={row.key} className="border-t border-hairline">
                          <th scope="row" className="py-3 pr-3 pl-5 text-left font-normal">
                            <RowName row={row} />
                          </th>
                          {row.prices ? (
                            row.prices.map((price, i) => (
                              <td
                                key={i}
                                className={cn(
                                  "px-3 py-3",
                                  columns[i].now
                                    ? "bg-butter-soft font-display text-lg font-bold text-butter-ink"
                                    : "text-[15px] text-muted-ink",
                                  row.muted && "opacity-60"
                                )}
                              >
                                {price}
                              </td>
                            ))
                          ) : (
                            <td colSpan={columns.length} className="px-3 py-3 text-sm text-muted-ink">
                              {t("groups.combo.byCombo")}
                            </td>
                          )}
                          <td className="py-3 pr-5 pl-3 text-[15px] font-semibold text-ink">
                            {row.sold != null && t("view.soldCount", { count: row.sold })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="@2xl:hidden">
                  {section.rows.map((row) => {
                    const nowAt = Math.max(0, columns.findIndex((c) => c.now));
                    const others = columns
                      .map((col, i) => ({ ...col, price: row.prices?.[i] }))
                      .filter((_, i) => i > nowAt);
                    return (
                      <li key={row.key} className="flex items-start justify-between gap-3 border-t border-hairline px-4 py-3">
                        <div className="min-w-0">
                          <RowName row={row} />
                          {row.prices && others.length > 0 && (
                            <p className="mt-0.5 text-[13px] text-muted-ink">
                              {others.map((o) => `${o.name} ${o.price}`).join(" ・ ")}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          {row.prices ? (
                            <p className={cn("font-display text-lg font-bold text-butter-ink", row.muted && "opacity-60")}>
                              {row.prices[nowAt]}
                            </p>
                          ) : (
                            <p className="text-sm text-muted-ink">{t("groups.combo.byCombo")}</p>
                          )}
                          {row.sold != null && (
                            <p className="text-[13px] text-muted-ink">{t("view.soldShort", { count: row.sold })}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        ))}

        {pairs.length > 0 && (
          <section className={cn(CARD, "px-4 pt-3.5 pb-1 @2xl:px-5")}>
            <h3 className={HEADING}>{t("view.pairsTitle")}</h3>
            <ul className="mt-2.5">
              {pairs.map((pair) => (
                <li
                  key={pair.key}
                  className="flex items-start justify-between gap-3 border-t border-hairline py-3 text-[15px] @2xl:flex-row-reverse @2xl:justify-end @2xl:gap-6"
                >
                  <span className="min-w-0 font-semibold break-words text-ink">{`${pair.a} ＋ ${pair.b}`}</span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 text-sm font-bold @2xl:w-28",
                      pair.ok ? "text-emerald-800" : "text-red-700"
                    )}
                  >
                    {pair.ok ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
                    <span>{t(pair.ok ? "view.together" : "view.notTogether")}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {coupons.length > 0 && (
          <section className={cn(CARD, "px-4 pt-3.5 pb-1 @2xl:px-5")}>
            <h3 className={HEADING}>{t("view.couponsTitle")}</h3>
            <ul className="mt-2.5">
              {coupons.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-x-4 gap-y-0.5 border-t border-hairline py-3 text-[15px]">
                  <span className="font-bold break-all text-ink">{c.code}</span>
                  <span className="text-ink">
                    {c.discountType === "percent"
                      ? t("view.couponPercent", { percent: c.value })
                      : t("view.couponFixed", { amount: Number(c.value).toLocaleString() })}
                  </span>
                  <span className="text-muted-ink">
                    {c.usageLimit
                      ? t("view.couponUsedOf", { used: c.usedCount ?? 0, limit: c.usageLimit })
                      : t("view.couponUsed", { used: c.usedCount ?? 0 })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={() => setPreviewOpen(true)}
          className="h-12 w-full gap-2 rounded-xl bg-white text-[15px] font-semibold lg:hidden"
        >
          <Eye className="size-4" aria-hidden />
          <span>{t("view.preview")}</span>
        </Button>
      </div>

      <div className="hidden flex-col gap-3.5 lg:sticky lg:top-4 lg:flex">
        {editButton()}
        <section className="surface-card max-h-[calc(100dvh-6rem)] overflow-y-auto p-5">
          <h3 className={cn(HEADING, "mb-3")}>{t("view.previewTitle")}</h3>
          {preview}
        </section>
      </div>
      {previewOpen && (
        <Drawer open showClose onClose={() => setPreviewOpen(false)} title={t("view.previewTitle")}>
          {preview}
        </Drawer>
      )}
    </div>
  );
}

function RowName({ row }: { row: Row }) {
  return (
    <>
      <span className={cn("block text-base font-bold break-words", row.muted ? "text-muted-ink" : "text-ink")}>
        {row.name}
      </span>
      {row.notes.map((note) => (
        <span key={note} className="block text-sm break-words whitespace-pre-line text-muted-ink">
          {note}
        </span>
      ))}
    </>
  );
}
