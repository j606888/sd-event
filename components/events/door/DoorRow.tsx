"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatClockTime } from "@/lib/format-event-date";
import { cn } from "@/lib/utils";
import { PaymentStatusBadge } from "@/components/events/registration/PaymentStatusBadge";
import { RoleBadge } from "@/components/events/registration/RoleBadge";
import type { Registration } from "@/types/registration";

type DoorRowProps = {
  registration: Registration;
  /** 搜尋時多顯示 Email 與電話，同名的人才分得出來 */
  showContact: boolean;
  disabled: boolean;
  onCheckIn: () => void;
};

/** 驗票名單的一列：看得到是誰、買什麼、付款了沒，右邊只有一顆入場鈕。 */
export function DoorRow({ registration: reg, showContact, disabled, onCheckIn }: DoorRowProps) {
  const t = useTranslations("events.door");
  const remaining = reg.attendees.filter((a) => !a.checkedIn).length;
  const refunded = reg.paymentStatus === "refunded";
  const paid = reg.paymentStatus === "confirmed";
  const lastEntry = reg.attendees
    .map((a) => a.checkedInAt)
    .filter((at): at is string => !!at)
    .sort()
    .at(-1);
  const contact = [reg.contactEmail, reg.contactPhone].filter(Boolean).join(" ・ ");
  // 單人報名且參加者就是聯絡人時，名字不用再寫一次，只留角色
  const sameAsContact =
    reg.attendees.length === 1 && reg.attendees[0].name.trim() === reg.contactName.trim();

  return (
    <li className="flex items-center gap-3 rounded-2xl border border-card-border bg-white py-2.5 pl-4 pr-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 text-[17px] font-bold break-words text-ink">{reg.contactName}</span>
          {sameAsContact && <RoleBadge role={reg.attendees[0].role} compact />}
        </div>
        {!sameAsContact && (
          <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-sm text-ink">
            {reg.attendees.map((a) => (
              <span key={a.id} className="inline-flex items-center gap-1.5">
                <RoleBadge role={a.role} compact />
                <span className={cn(a.checkedIn && remaining > 0 && "text-muted-ink line-through")}>
                  {a.name}
                </span>
              </span>
            ))}
          </div>
        )}
        {showContact && contact && (
          <div className="text-[13px] break-all text-muted-ink">{contact}</div>
        )}
        <div className="text-[13px] text-muted-ink">{reg.itemSummary}</div>
        <PaymentStatusBadge status={reg.paymentStatus} />
      </div>

      {reg.attendees.length === 0 ? null : refunded ? (
        <span className="shrink-0 text-[13px] text-muted-ink">{t("refundedNoEntry")}</span>
      ) : remaining === 0 ? (
        <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-brand-strong">
          <Check className="size-4" strokeWidth={3} />
          <span>{lastEntry ? t("enteredAt", { time: formatClockTime(lastEntry) }) : t("entered")}</span>
        </span>
      ) : (
        <button
          type="button"
          onClick={onCheckIn}
          disabled={disabled}
          className={cn(
            "h-12 min-w-23 shrink-0 cursor-pointer rounded-xl px-3 text-[15px] font-bold text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-60",
            paid ? "bg-brand hover:bg-brand-hover" : "bg-butter hover:bg-butter-hover"
          )}
        >
          {remaining > 1 ? t("checkInCount", { count: remaining }) : t("checkIn")}
        </button>
      )}
    </li>
  );
}
