"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatClockTime } from "@/lib/format-event-date";
import { entryLabel } from "@/lib/registration-number";
import { cn } from "@/lib/utils";
import type { EventGuest } from "@/types/guest";
import { SourceTag } from "./SourceTag";
import { ROW_BUTTON, ROW_NUMBER, ROW_SELECTED, ROW_SHELL, TABLE_GRID } from "./registration-table";

/** 報名狀況裡邀請名單的一列。沒有聯絡方式與票券，中間幾欄併起來寫這個人是誰 */
export function GuestRow({
  guest,
  canManage,
  selected,
  onSelect,
}: {
  guest: EventGuest;
  canManage: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations("events.guests");
  const tRow = useTranslations("events.registrationRow");
  const about = [guest.studio, guest.note].filter(Boolean).join(" ・ ") || t("noPayment");
  return (
    <div className={cn(ROW_SHELL, selected && ROW_SELECTED)}>
      <button
        type="button"
        onClick={onSelect}
        aria-label={tRow("viewDetailAria", { name: guest.name })}
        className={ROW_BUTTON}
      />
      <div
        className={cn(
          "flex min-h-[68px] items-center gap-2.5 px-4 py-2 text-sm text-ink",
          TABLE_GRID[canManage ? "admin" : "staff"]
        )}
      >
        <span className={cn(ROW_NUMBER, "shrink-0")}>{entryLabel({ kind: "guest", number: guest.number })}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 text-base font-bold break-words">{guest.name}</span>
            <SourceTag source="guest" />
          </div>
          <span className="text-[13px] break-words text-muted-ink @2xl:hidden">{about}</span>
        </div>
        <span
          className={cn(
            "hidden min-w-0 break-words text-muted-ink @2xl:block",
            canManage
              ? "@2xl:col-span-2 @4xl:col-span-3 @5xl:col-span-4"
              : "@4xl:col-span-2 @5xl:col-span-3"
          )}
        >
          {about}
        </span>
        <span className="shrink-0 text-[13px] font-semibold text-brand-strong">
          {guest.checkedInAt && t("enteredAt", { time: formatClockTime(guest.checkedInAt) })}
        </span>
        <ChevronRight className="size-[18px] shrink-0 text-muted-ink @2xl:justify-self-end" aria-hidden />
      </div>
    </div>
  );
}
