"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatClockTime } from "@/lib/format-event-date";
import { entryLabel } from "@/lib/registration-number";
import { cn } from "@/lib/utils";
import type { EventGuest } from "@/types/guest";
import { SourceTag } from "./SourceTag";

/** 報名狀況裡邀請名單的一列 */
export function GuestRow({
  guest,
  selected,
  onSelect,
}: {
  guest: EventGuest;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations("events.guests");
  const about = [guest.studio, guest.note].filter(Boolean).join(" ・ ");
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex min-h-[68px] w-full cursor-pointer items-center gap-3 rounded-2xl border bg-white py-2 pl-4 pr-3.5 text-left transition-colors",
        selected ? "border-brand bg-brand-soft/50 ring-1 ring-brand" : "border-card-border hover:border-brand"
      )}
    >
      <span className="w-9 shrink-0 font-display text-[15px] font-bold text-muted-ink tabular-nums">
        {entryLabel({ kind: "guest", number: guest.number })}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-base font-bold text-ink">{guest.name}</span>
          <SourceTag source="guest" />
        </span>
        <span className="text-[13px] break-words text-muted-ink">{about || t("noPayment")}</span>
      </span>
      {guest.checkedInAt && (
        <span className="shrink-0 text-[13px] font-semibold text-brand-strong">
          {t("enteredAt", { time: formatClockTime(guest.checkedInAt) })}
        </span>
      )}
      <ChevronRight className="size-[18px] shrink-0 text-muted-ink" aria-hidden />
    </button>
  );
}
