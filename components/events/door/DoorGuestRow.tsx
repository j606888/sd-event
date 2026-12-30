"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { SourceTag } from "@/components/events/registration/SourceTag";
import { formatClockTime } from "@/lib/format-event-date";
import { entryLabel } from "@/lib/registration-number";
import type { EventGuest } from "@/types/guest";

type DoorGuestRowProps = {
  guest: EventGuest;
  disabled: boolean;
  onCheckIn: () => void;
  onViewDetail: () => void;
};

/** 驗票名單裡受邀的人：不用付款，按一下就入場 */
export function DoorGuestRow({ guest, disabled, onCheckIn, onViewDetail }: DoorGuestRowProps) {
  const t = useTranslations("events.door");
  const tGuests = useTranslations("events.guests");
  const about = [guest.studio, guest.note].filter(Boolean).join(" ・ ");
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-card-border bg-white pr-3">
      <button
        type="button"
        onClick={onViewDetail}
        className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-2xl py-3 pl-4 text-left"
      >
        <span className="w-9 shrink-0 font-display text-[15px] leading-6 font-bold text-muted-ink tabular-nums">
          {entryLabel({ kind: "guest", number: guest.number })}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 text-[17px] font-bold break-words text-ink">{guest.name}</span>
            <SourceTag source="guest" />
          </span>
          <span className="text-[13px] break-words text-muted-ink">{about || tGuests("noPayment")}</span>
        </span>
      </button>
      {guest.checkedIn ? (
        <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-brand-strong">
          <Check className="size-4" strokeWidth={3} />
          <span>
            {guest.checkedInAt ? t("enteredAt", { time: formatClockTime(guest.checkedInAt) }) : t("entered")}
          </span>
        </span>
      ) : (
        <button
          type="button"
          onClick={onCheckIn}
          disabled={disabled}
          className="h-12 min-w-23 shrink-0 cursor-pointer rounded-xl bg-brand px-3 text-[15px] font-bold text-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t("checkIn")}
        </button>
      )}
    </li>
  );
}
