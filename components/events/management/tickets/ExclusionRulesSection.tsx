"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { groupKeyOf } from "@/lib/ticket-draft";
import { ADD_LINK, EditorSection, ICON_BUTTON, SELECT } from "./editor-parts";

/** 哪些不能一起買：一條規則一句話。只有一區（或沒有分區）時用不到 */
export function ExclusionRulesSection({ tickets }: { tickets: TicketDraftsForm }) {
  const t = useTranslations("tickets");
  const tCommon = useTranslations("common");
  const { groups, groupExclusions } = tickets.drafts;
  const [adding, setAdding] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");

  if (groups.length < 2) return null;

  const options = groups.map((g, i) => ({ key: groupKeyOf(g, i), title: g.title || t("untitledGroup") }));
  const titleOf = (key: string) => options.find((o) => o.key === key)?.title ?? "";
  const hasRule = (x: string, y: string) =>
    groupExclusions.some((pair) => x !== y && pair.includes(x) && pair.includes(y));
  const allPaired = groupExclusions.length >= (groups.length * (groups.length - 1)) / 2;

  const close = () => {
    setAdding(false);
    setA("");
    setB("");
  };
  const picker = (value: string, onChange: (key: string) => void, other: string, label: string) => (
    <select className={SELECT} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{t("exclusions.pickPlaceholder")}</option>
      {options
        .filter((o) => o.key !== other && !hasRule(o.key, other))
        .map((o) => (
          <option key={o.key} value={o.key}>
            {o.title}
          </option>
        ))}
    </select>
  );

  return (
    <EditorSection title={t("exclusions.title")} hint={t("exclusions.description")}>
      {groupExclusions.length > 0 && (
        <ul className="flex flex-col gap-2">
          {groupExclusions.map(([x, y]) => (
            <li
              key={`${x}|${y}`}
              className="flex items-center justify-between gap-2 rounded-xl bg-paper py-1.5 pr-1.5 pl-4 text-[15px] font-medium text-ink"
            >
              <span className="min-w-0 break-words">{t("exclusions.rule", { a: titleOf(x), b: titleOf(y) })}</span>
              <button
                type="button"
                onClick={() => tickets.removeExclusion(x, y)}
                className={ICON_BUTTON}
                aria-label={t("exclusions.removeAria")}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="flex flex-col gap-3 rounded-xl border border-card-border p-3.5">
          <div className="flex flex-col items-center gap-2 text-[15px] text-ink sm:flex-row">
            {picker(a, setA, b, t("exclusions.groupAAria"))}
            <span className="shrink-0">{t("exclusions.and")}</span>
            {picker(b, setB, a, t("exclusions.groupBAria"))}
            <span className="shrink-0">{t("exclusions.cannotCombine")}</span>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={!a || !b}
              onClick={() => {
                tickets.addExclusion(a, b);
                close();
              }}
              className="h-11 px-5 font-semibold"
            >
              {t("exclusions.confirm")}
            </Button>
            <Button type="button" variant="outline" onClick={close} className="h-11 bg-white px-5">
              {tCommon("cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} disabled={allPaired} className={ADD_LINK}>
          <Plus className="size-4" aria-hidden />
          <span>{t("exclusions.add")}</span>
        </button>
      )}
    </EditorSection>
  );
}
