"use client";

import { useState } from "react";
import { CircleHelp, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";

/** 「沒有符合你的賣法？」：放在步驟列那一排（flex-wrap），展開的說明自己佔一整排 */
export function WizardHelp() {
  const t = useTranslations("ticketWizard.help");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-full bg-white pl-2.5 pr-3.5 text-sm font-medium text-ink ring-1 ring-inset ring-card-border hover:bg-paper cursor-pointer"
      >
        <CircleHelp className="size-[18px] text-brand-strong" aria-hidden />
        {t("button")}
      </button>
      {open && (
        <div className="flex basis-full flex-wrap items-center gap-4 rounded-xl bg-brand-soft px-4 py-4">
          <div className="min-w-0 flex-1 basis-64">
            <p className="font-bold text-ink">{t("title")}</p>
            <p className="mt-1 text-sm text-gray-700">{t("body")}</p>
          </div>
          <a
            href="https://ig.me/m/damn.dingding"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90"
          >
            <MessageCircle className="size-4" aria-hidden />
            {t("cta")}
          </a>
        </div>
      )}
    </>
  );
}
