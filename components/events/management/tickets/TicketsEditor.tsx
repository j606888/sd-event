"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import type { Location } from "@/hooks/use-event-form";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { groupKeyOf, itemGroupKey } from "@/lib/ticket-draft";
import { CouponsSection } from "./CouponsSection";
import { ExclusionRulesSection } from "./ExclusionRulesSection";
import { TicketGroupFields } from "./TicketGroupFields";
import { TicketItemDrawer } from "./TicketItemDrawer";
import { TicketRows } from "./TicketRows";
import { TiersSection } from "./TiersSection";
import { ADD_LINK, EditorSection } from "./editor-parts";

type TicketsEditorProps = {
  tickets: TicketDraftsForm;
  locations: Location[];
  eventLocationId: number | null;
  allowMultiple: boolean;
  onWizard: () => void;
};

/** 編輯票券的內容（外框與儲存在 EditScreen）：所有設定都在這一頁，改了都要按「儲存」才生效 */
export function TicketsEditor({ tickets, locations, eventLocationId, allowMultiple, onWizard }: TicketsEditorProps) {
  const t = useTranslations("tickets");
  const { drafts } = tickets;
  const { groups, purchaseItems } = drafts;
  const [openItem, setOpenItem] = useState<number | null>(null);

  const itemsIn = (key: string | null) =>
    purchaseItems.flatMap((item, index) => (itemGroupKey(item) === key ? [{ item, index }] : []));
  const ungrouped = itemsIn(null);

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-4">
      <TiersSection tickets={tickets} />

      <EditorSection title={t("edit.ticketsTitle")} hint={t("edit.ticketsHint")}>
        {groups.length === 0 ? (
          <TicketRows tickets={tickets} rows={ungrouped} groupKey={null} onMore={setOpenItem} />
        ) : (
          <div className="flex flex-col divide-y divide-hairline border-t border-hairline">
            {groups.map((group, index) => {
              const key = groupKeyOf(group, index);
              return (
                <TicketGroupFields
                  key={key}
                  tickets={tickets}
                  group={group}
                  index={index}
                  rows={itemsIn(key)}
                  onMore={setOpenItem}
                />
              );
            })}
            {ungrouped.length > 0 && (
              <div className="flex flex-col gap-2 py-5">
                <p className="font-semibold text-amber-700">{t("groups.ungroupedTitle")}</p>
                <p className="text-sm text-amber-700">{t("edit.ungroupedHint")}</p>
                <TicketRows tickets={tickets} rows={ungrouped} groupKey={null} onMore={setOpenItem} hideAdd />
              </div>
            )}
          </div>
        )}
        <div className="border-t border-hairline pt-4">
          <button
            type="button"
            onClick={() => tickets.addGroup(allowMultiple)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-card-border bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
          >
            <Plus className="size-4" aria-hidden />
            <span>{t("edit.addGroup")}</span>
          </button>
          {groups.length === 0 && <p className="mt-2 text-[13px] text-muted-ink">{t("edit.addGroupHint")}</p>}
        </div>
      </EditorSection>

      <ExclusionRulesSection tickets={tickets} />
      <CouponsSection tickets={tickets} />

      <EditorSection title={t("flag.title")} hint={t("flag.description")}>
        <Input
          aria-label={t("flag.title")}
          placeholder={t("flag.placeholder")}
          value={drafts.attendeeFlagLabel}
          onChange={(e) => tickets.setAttendeeFlagLabel(e.target.value)}
          maxLength={40}
          className="h-11"
        />
      </EditorSection>

      {/* 有分區時金額一律由系統計算，沒有這個選項 */}
      {groups.length === 0 && (
        <EditorSection title={t("settings.amountCalc")}>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink">
            <input
              type="checkbox"
              checked={!drafts.autoCalcAmount}
              onChange={(e) => tickets.setAutoCalcAmount(!e.target.checked)}
              className="size-5 rounded border-gray-300 accent-brand"
            />
            <span>{t("settings.manualAmount")}</span>
          </label>
        </EditorSection>
      )}

      <div className="flex flex-col items-center pt-2 text-center">
        <button type="button" onClick={onWizard} className={ADD_LINK}>
          {t("edit.wizard")}
        </button>
        <p className="max-w-md text-[13px] text-muted-ink">{t("edit.wizardHint")}</p>
      </div>

      {openItem != null && purchaseItems[openItem] && (
        <Drawer open showClose onClose={() => setOpenItem(null)} title={t("edit.moreTitle")}>
          <TicketItemDrawer
            key={openItem}
            drafts={drafts}
            index={openItem}
            locations={locations}
            eventLocationId={eventLocationId}
            onDone={(patch) => {
              tickets.patchItem(openItem, patch);
              setOpenItem(null);
            }}
            onDelete={() => {
              tickets.removeItem(openItem);
              setOpenItem(null);
            }}
            onCancel={() => setOpenItem(null)}
          />
        </Drawer>
      )}
    </div>
  );
}
