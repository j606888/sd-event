"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { groupKeyOf, itemGroupKey, type PurchaseItemDraft, type PurchaseItemGroupDraft } from "@/lib/ticket-draft";
import { ComboPricingPanel } from "./ComboPricingPanel";
import { TicketRows } from "./TicketRows";
import { FIELD_LABEL, ICON_BUTTON, SELECT } from "./editor-parts";
import { RULE_OPTIONS, parseRuleKey, ruleKeyOf, type RuleKey } from "./tier-view";

type TicketGroupFieldsProps = {
  tickets: TicketDraftsForm;
  group: PurchaseItemGroupDraft;
  index: number;
  rows: { item: PurchaseItemDraft; index: number }[];
  onMore: (index: number) => void;
};

/** 一區票券：名稱、報名者怎麼選、裡面的票 */
export function TicketGroupFields({ tickets, group, index, rows, onMore }: TicketGroupFieldsProps) {
  const t = useTranslations("tickets");
  const tRules = useTranslations("tickets.groups.rules");
  const { groups, groupExclusions, purchaseItems } = tickets.drafts;
  const key = groupKeyOf(group, index);
  const byCombo = group.selectionMode === "multiple" && group.comboPricing === true;

  /**
   * 「必選 + 不能一起買」做得出來，但報名者過不了：伺服器先檢查必選、再檢查互斥，
   * 所以另一區等於永遠選不到。設定的當下就提醒。
   */
  const blocked = group.required
    ? groups
        .filter((g, i) => groupExclusions.some((pair) => pair.includes(key) && pair.includes(groupKeyOf(g, i))) && i !== index)
        .map((g) => g.title || t("untitledGroup"))
    : [];

  const remove = () => {
    const title = group.title || t("untitledGroup");
    if (rows.length > 0 && !window.confirm(t("groups.deleteConfirm", { title }))) return;
    tickets.removeGroup(index);
  };

  return (
    <div className="flex flex-col gap-3.5 py-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`group-title-${index}`} className={FIELD_LABEL}>
            {t("edit.groupName")}
          </label>
          <Input
            id={`group-title-${index}`}
            placeholder={t("groups.namePlaceholder")}
            value={group.title}
            onChange={(e) => tickets.patchGroup(index, { title: e.target.value })}
            className="h-11 text-[15px]"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`group-rule-${index}`} className={FIELD_LABEL}>
            {t("groups.ruleLabel")}
          </label>
          <div className="flex items-center gap-1">
            <select
              id={`group-rule-${index}`}
              className={SELECT}
              value={ruleKeyOf(group)}
              onChange={(e) => tickets.patchGroup(index, parseRuleKey(e.target.value as RuleKey))}
            >
              {RULE_OPTIONS.map((rule) => (
                <option key={rule} value={rule}>
                  {tRules(rule)}
                </option>
              ))}
            </select>
            <button type="button" onClick={remove} className={ICON_BUTTON} aria-label={t("groups.deleteAria")}>
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      </div>
      {blocked.length > 0 && (
        <p className="flex items-start gap-1.5 text-sm text-amber-700">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t("groups.requiredConflict", { titles: blocked.join(t("groups.titleSeparator")) })}</span>
        </p>
      )}
      <TicketRows tickets={tickets} rows={rows} groupKey={key} byCombo={byCombo} onMore={onMore} />
      {group.selectionMode === "multiple" && (
        <ComboPricingPanel
          tickets={tickets}
          group={group}
          index={index}
          itemCount={rows.filter(({ item }) => !item.hidden).length}
          giftCandidates={purchaseItems.flatMap((item) =>
            item.id != null && !item.hidden && itemGroupKey(item) !== key ? [{ id: item.id, name: item.name }] : []
          )}
        />
      )}
    </div>
  );
}
