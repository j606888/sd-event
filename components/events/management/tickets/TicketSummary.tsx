"use client";

import { useState } from "react";
import { Check, ChevronRight, Eye, Pencil, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PurchaseItemDraft, UseEventFormReturn } from "@/hooks/use-event-form";
import { cn } from "@/lib/utils";
import { PriceTiersCard, activeTierIndex, tierRangeLabel } from "./PriceTiersCard";
import {
  RULE_OPTIONS,
  groupKeyOf,
  itemGroupKey,
  parseRuleKey,
  ruleKeyOf,
} from "./TicketGroupsCard";

type TicketSummaryProps = {
  form: UseEventFormReturn;
  onPreview: () => void;
  onAdvanced: () => void;
  onRerun: () => void;
};

const EDIT_LINK =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-sm font-semibold text-brand-strong hover:bg-brand-soft";
const CARD = "surface-card px-4 py-4 sm:px-6";
const BOTTOM_LINK =
  "flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-left text-[15px] font-medium text-ink";

/**
 * 票券設定的預設畫面：先看得懂現在賣什麼、什麼時候換價，要改哪一段再按那一段的「修改」。
 * 票券區塊、互斥、折扣碼這些完整設定都還在「進階設定」。
 */
export function TicketSummary({ form, onPreview, onAdvanced, onRerun }: TicketSummaryProps) {
  const { purchaseItems, priceTiers, groups, groupExclusions } = form;
  const t = useTranslations("tickets");
  const tRules = useTranslations("tickets.groups.rules");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [tiersOpen, setTiersOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<number | null>(null);

  const activeIndex = activeTierIndex(priceTiers);
  const indexed = purchaseItems.map((item, index) => ({ item, index }));
  const sections =
    groups.length > 0
      ? groups.map((group, groupIndex) => {
          const key = groupKeyOf(group, groupIndex);
          return {
            key,
            group,
            groupIndex,
            items: indexed.filter(({ item }) => itemGroupKey(item) === key),
            conflicts: groupExclusions
              .filter((pair) => pair.includes(key))
              .map(([a, b]) => (a === key ? b : a))
              .map((other) => groups.find((g, i) => groupKeyOf(g, i) === other)?.title)
              .filter((title): title is string => !!title),
          };
        })
      : [];
  const ungrouped = indexed.filter(({ item }) => itemGroupKey(item) === null);
  const drawerGroup = editingGroup != null ? groups[editingGroup] : undefined;

  const renderItem = (item: PurchaseItemDraft, index: number, byCombo: boolean) => {
    const cells = priceTiers.map((tier, i) => {
      const price = (item.prices ?? []).find((p) =>
        tier.id != null ? p.tierId === tier.id : p.tierDraftIndex === i
      );
      return {
        name: tier.name || t("tierN", { n: i + 1 }),
        value:
          price?.available === false
            ? t("summary.notOnSale")
            : `$${(price?.amount ?? item.amount).toLocaleString()}`,
        active: i === activeIndex,
      };
    });
    return (
      <li key={item.id ?? `draft-${index}`}>
        <button
          type="button"
          onClick={() => form.openPurchaseItemEditor(index)}
          aria-label={t("item.editAria", { name: item.name })}
          className="flex w-full cursor-pointer flex-col gap-2.5 py-3.5 text-left"
        >
          <span className="flex w-full items-start justify-between gap-3">
            <span className={cn("min-w-0 text-base font-bold break-words", item.hidden ? "text-muted-ink" : "text-ink")}>
              {item.name}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-sm font-semibold text-brand-strong">
              <Pencil className="size-3.5" aria-hidden />
              <span>{tCommon("edit")}</span>
            </span>
          </span>
          {((item.seatCount ?? 1) > 1 || item.hidden) && (
            <span className="flex flex-wrap gap-2 text-[13px] text-muted-ink">
              {(item.seatCount ?? 1) > 1 && <span>{t("item.bundle", { count: item.seatCount ?? 1 })}</span>}
              {item.hidden && <span>{t("item.hiddenOnForm")}</span>}
            </span>
          )}
          {byCombo ? (
            <span className="text-sm text-muted-ink">{t("groups.combo.byCombo")}</span>
          ) : cells.length > 0 ? (
            <span className="grid w-full grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-1.5">
              {cells.map((cell, i) => (
                <span
                  key={i}
                  className={cn(
                    "flex min-w-0 flex-col rounded-xl px-3 py-2",
                    cell.active ? "bg-butter-soft text-butter-ink" : "bg-paper text-ink"
                  )}
                >
                  <span className={cn("text-[13px] break-words", !cell.active && "text-muted-ink")}>
                    {cell.name}
                  </span>
                  <span className="font-display text-base font-bold tabular-nums">{cell.value}</span>
                </span>
              ))}
            </span>
          ) : (
            <span className="font-display text-base font-bold text-ink tabular-nums">
              {`$${item.amount.toLocaleString()}`}
            </span>
          )}
        </button>
      </li>
    );
  };

  const addButton = (groupKey?: string) => (
    <button type="button" onClick={() => form.openPurchaseItemAdder(groupKey)} className={cn(EDIT_LINK, "-ml-2.5")}>
      <Plus className="size-4" aria-hidden />
      <span>{t("groups.addTicket")}</span>
    </button>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <section className={CARD}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-ink">{t("summary.tiersTitle")}</h3>
          <button
            type="button"
            onClick={() => setTiersOpen(true)}
            aria-label={t("summary.editAria", { name: t("summary.tiersTitle") })}
            className={cn(EDIT_LINK, "-mr-2.5")}
          >
            <Pencil className="size-3.5" aria-hidden />
            <span>{tCommon("edit")}</span>
          </button>
        </div>
        {priceTiers.length === 0 ? (
          <p className="text-[15px] text-muted-ink">{t("summary.singlePrice")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-hairline">
            {priceTiers.map((tier, i) => (
              <li key={tier.id ?? `draft-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2.5">
                <span className="font-semibold break-words text-ink">{tier.name || t("tierN", { n: i + 1 })}</span>
                {i === activeIndex && (
                  <span className="rounded-full bg-butter-soft px-2.5 py-0.5 text-[13px] font-semibold text-butter-ink">
                    {t("currentTier")}
                  </span>
                )}
                <span className="ml-auto text-sm whitespace-nowrap text-muted-ink tabular-nums">
                  {tierRangeLabel(priceTiers, i, t, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {sections.map(({ key, group, groupIndex, items, conflicts }) => {
        const title = group.title || t("untitledGroup");
        const rule = RULE_OPTIONS.find((o) => o.value === ruleKeyOf(group))!;
        return (
          <section key={key} className={CARD}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 pt-2">
                <h3 className="font-display text-base font-bold break-words text-ink">{title}</h3>
                <p className="text-sm text-muted-ink">{tRules(rule.labelKey)}</p>
                {conflicts.length > 0 && (
                  <p className="text-sm text-muted-ink">
                    {t("summary.conflicts", { titles: conflicts.join(t("groups.titleSeparator")) })}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingGroup(groupIndex)}
                aria-label={t("summary.editAria", { name: title })}
                className={cn(EDIT_LINK, "-mr-2.5")}
              >
                <Pencil className="size-3.5" aria-hidden />
                <span>{t("summary.editRule")}</span>
              </button>
            </div>
            {items.length > 0 ? (
              <ul className="mt-1 flex flex-col divide-y divide-hairline">
                {items.map(({ item, index }) =>
                  renderItem(item, index, group.selectionMode === "multiple" && !!group.comboPricing)
                )}
              </ul>
            ) : (
              <p className="py-3 text-sm text-muted-ink">{t("groups.emptyGroup")}</p>
            )}
            {addButton(key)}
          </section>
        );
      })}

      {ungrouped.length > 0 && (
        <section className={CARD}>
          <h3 className="font-display text-base font-bold text-ink">
            {groups.length > 0 ? t("groups.ungroupedTitle") : t("groups.title")}
          </h3>
          {groups.length > 0 && <p className="text-sm text-amber-700">{t("groups.ungroupedHint")}</p>}
          <ul className="mt-1 flex flex-col divide-y divide-hairline">
            {ungrouped.map(({ item, index }) => renderItem(item, index, false))}
          </ul>
          {groups.length === 0 && addButton()}
        </section>
      )}

      <div className={cn(CARD, "flex flex-col divide-y divide-hairline py-1")}>
        <button type="button" onClick={onPreview} className={BOTTOM_LINK}>
          <span className="inline-flex items-center gap-2">
            <Eye className="size-4 text-muted-ink" aria-hidden />
            <span>{t("settings.previewButton")}</span>
          </span>
          <ChevronRight className="size-4 text-muted-ink" aria-hidden />
        </button>
        <button type="button" onClick={onAdvanced} className={BOTTOM_LINK}>
          <span className="flex flex-col py-2">
            <span>{t("summary.advanced")}</span>
            <span className="text-[13px] font-normal text-muted-ink">{t("summary.advancedHint")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-ink" aria-hidden />
        </button>
        <button type="button" onClick={onRerun} className={BOTTOM_LINK}>
          <span className="flex flex-col py-2">
            <span>{t("summary.rerun")}</span>
            <span className="text-[13px] font-normal text-muted-ink">{t("summary.rerunHint")}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-ink" aria-hidden />
        </button>
      </div>

      {tiersOpen && (
        <Drawer open showClose onClose={() => setTiersOpen(false)} title={t("summary.tiersTitle")}>
          {/* 抽屜不能疊兩層：從這裡跳去改票券時先收起來 */}
          <PriceTiersCard
            form={{
              ...form,
              openPurchaseItemEditor: (index) => {
                setTiersOpen(false);
                form.openPurchaseItemEditor(index);
              },
            }}
          />
        </Drawer>
      )}

      {drawerGroup && editingGroup != null && (
        <Drawer
          open
          showClose
          onClose={() => setEditingGroup(null)}
          title={t("summary.editAria", { name: drawerGroup.title || t("untitledGroup") })}
        >
          <div className="flex flex-col gap-5 pb-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="group-title">{t("summary.groupName")}</Label>
              <Input
                id="group-title"
                className="h-12 text-base"
                value={drawerGroup.title}
                placeholder={t("groups.namePlaceholder")}
                onChange={(e) => form.updateGroup(editingGroup, "title", e.target.value)}
                onBlur={() => form.persistGroup(editingGroup)}
              />
            </div>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("groups.ruleLabel")}>
              <span className="text-sm font-medium text-ink">{t("groups.ruleLabel")}</span>
              {RULE_OPTIONS.map((option) => {
                const on = ruleKeyOf(drawerGroup) === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      const next = parseRuleKey(option.value);
                      form.updateGroup(editingGroup, "selectionMode", next.selectionMode);
                      form.updateGroup(editingGroup, "required", next.required);
                      // 組合價只適用可複選；改成擇一時後端會關掉，這裡同步
                      if (next.selectionMode === "single") form.updateGroup(editingGroup, "comboPricing", false);
                      form.persistGroup(editingGroup, next);
                    }}
                    className={cn(
                      "flex min-h-13 cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-4 py-2 text-left text-[15px] font-medium text-ink",
                      on ? "border-brand bg-brand-soft" : "border-card-border bg-white"
                    )}
                  >
                    <span>{tRules(option.labelKey)}</span>
                    {on && <Check className="size-5 shrink-0" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>
        </Drawer>
      )}
    </div>
  );
}
