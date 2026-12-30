"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { TABLE_GRID } from "./registration-table";

/** 表格的欄位名稱；手機是卡片，不顯示 */
export function RegistrationTableHeader({ canManage }: { canManage: boolean }) {
  const t = useTranslations("events.registrationTable");
  return (
    <div
      className={cn(
        "hidden bg-paper py-3 text-[13px] font-semibold text-muted-ink",
        TABLE_GRID[canManage ? "admin" : "staff"]
      )}
    >
      <span>{t("number")}</span>
      <span>{t("name")}</span>
      <span className="hidden @4xl:block @5xl:hidden">{t("contact")}</span>
      <span className="hidden @5xl:block">{t("phone")}</span>
      <span className="hidden @5xl:block">{t("email")}</span>
      <span>{t("tickets")}</span>
      {canManage && <span className="text-right">{t("amount")}</span>}
      <span>{t("payment")}</span>
      <span />
    </div>
  );
}
