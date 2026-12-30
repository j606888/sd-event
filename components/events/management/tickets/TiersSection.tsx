"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { ADD_LINK, EditorSection, FIELD_LABEL, ICON_BUTTON } from "./editor-parts";

/** 什麼時候換價：一段接著一段，最後一段沒有截止日，賣到活動結束 */
export function TiersSection({ tickets }: { tickets: TicketDraftsForm }) {
  const t = useTranslations("tickets");
  const { priceTiers } = tickets.drafts;

  return (
    <EditorSection title={t("edit.tiersTitle")} hint={t(priceTiers.length > 0 ? "edit.tiersHint" : "edit.singlePrice")}>
      {priceTiers.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {priceTiers.map((tier, i) => {
            const isLast = i === priceTiers.length - 1;
            return (
              <li
                key={tier.id ?? `draft-${i}`}
                className="flex flex-col gap-3 rounded-xl border border-card-border p-3.5"
              >
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`tier-name-${i}`} className={FIELD_LABEL}>
                    {t("edit.name")}
                  </label>
                  <div className="flex items-center gap-1">
                    <Input
                      id={`tier-name-${i}`}
                      placeholder={t("tiers.namePlaceholder")}
                      value={tier.name}
                      onChange={(e) => tickets.patchTier(i, { name: e.target.value })}
                      className="h-11"
                    />
                    <button
                      type="button"
                      onClick={() => tickets.removeTier(i)}
                      className={ICON_BUTTON}
                      aria-label={t("tiers.removeAria", { tier: tier.name || String(i + 1) })}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`tier-end-${i}`} className={FIELD_LABEL}>
                    {t("edit.sellUntil")}
                  </label>
                  {/* 舊活動的最後一段可能帶著截止日：照原樣顯示，清空就會變成賣到活動結束 */}
                  {isLast && !tier.endsAt ? (
                    <p id={`tier-end-${i}`} className="flex h-11 items-center text-[15px] text-ink">
                      {t("tiers.rangeEventEnd")}
                    </p>
                  ) : (
                    <Input
                      id={`tier-end-${i}`}
                      type="date"
                      value={tier.endsAt}
                      onChange={(e) => tickets.patchTier(i, { endsAt: e.target.value })}
                      className="h-11"
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={tickets.addTier} className={ADD_LINK}>
        <Plus className="size-4" aria-hidden />
        <span>{t(priceTiers.length > 0 ? "edit.addTier" : "edit.startTiers")}</span>
      </button>
    </EditorSection>
  );
}
