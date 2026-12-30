"use client";

import { ChevronRight, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { PaymentStatusBadge } from "./PaymentStatusBadge";
import { RoleBadge } from "./RoleBadge";
import { SourceTag } from "./SourceTag";
import type { Registration } from "@/types/registration";

type RegistrationRowProps = {
  registration: Registration;
  /** 管理員為 true；驗票人員為 false：不顯示金額、折扣碼，也沒有確認收款 */
  canManage: boolean;
  selected: boolean;
  /** 這一列的動作正在送出 */
  busy: boolean;
  disabled: boolean;
  onSelect: () => void;
  onConfirmPayment: () => void;
};

/**
 * 報名狀況的一列：只看誰報名、付款了沒，點下去看明細。
 * 唯一的按鈕是「確認收款」，而且只給已經回報轉帳的人；入場在「驗票入場」那一頁。
 */
export function RegistrationRow({
  registration: reg,
  canManage,
  selected,
  busy,
  disabled,
  onSelect,
  onConfirmPayment,
}: RegistrationRowProps) {
  const t = useTranslations("events.registrationRow");
  const tCommon = useTranslations("common");
  const checkedIn = reg.attendees.filter((a) => a.checkedIn).length;
  const entered =
    checkedIn === 0
      ? null
      : checkedIn < reg.attendees.length
        ? t("partiallyCheckedIn", { checked: checkedIn, total: reg.attendees.length })
        : t("checkedIn");
  const canConfirm = canManage && reg.paymentStatus === "reported";
  // 單人報名且參加者就是聯絡人時，名字不用再寫一次，只留角色
  const sameAsContact =
    reg.attendees.length === 1 && reg.attendees[0].name.trim() === reg.contactName.trim();

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-white py-2 pl-4 pr-2 transition-colors",
        selected ? "border-brand bg-brand-soft/50 ring-1 ring-brand" : "border-card-border hover:border-brand"
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={t("viewDetailAria", { name: reg.contactName })}
        className="flex min-h-[52px] min-w-0 flex-1 cursor-pointer items-start gap-3 py-1 text-left @2xl:items-center"
      >
        <span className="w-9 shrink-0 font-display text-[15px] leading-6 font-bold text-muted-ink tabular-nums">
          {`#${reg.number}`}
        </span>
        <span className="flex min-w-0 flex-1 flex-col items-start justify-center gap-1 @2xl:flex-row @2xl:items-center @2xl:gap-4">
        <span className="flex min-w-0 flex-col gap-1 @2xl:flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-base font-bold text-ink">{reg.contactName}</span>
            {sameAsContact && <RoleBadge role={reg.attendees[0].role} compact />}
            <SourceTag source={reg.source} />
            {reg.hidden && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-px text-[11px] font-bold text-amber-800">
                <EyeOff className="size-3" />
                <span>{t("hidden")}</span>
              </span>
            )}
          </span>
          {!sameAsContact && reg.attendees.length > 0 && (
            <span className="flex flex-wrap gap-x-2.5 gap-y-1 text-[13px] text-muted-ink">
              {reg.attendees.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1.5">
                  <RoleBadge role={a.role} compact />
                  {a.name}
                </span>
              ))}
            </span>
          )}
        </span>

        <span className="flex min-w-0 flex-col gap-0.5 text-[13px] text-muted-ink @2xl:w-[200px] @2xl:shrink-0">
          {reg.contactPhone && (
            <span className="font-display text-sm font-semibold tracking-wide text-ink tabular-nums">
              {reg.contactPhone}
            </span>
          )}
          <span className={cn("truncate", reg.paymentStatus === "refunded" && "line-through")}>
            {[
              reg.receivedBy ? t("receivedBy", { name: reg.receivedBy }) : null,
              reg.itemSummary,
              canManage && reg.totalAmount != null ? `NT$ ${reg.totalAmount.toLocaleString()}` : null,
              canManage && reg.couponCode ? reg.couponCode : null,
            ]
              .filter(Boolean)
              .join(" ・ ")}
          </span>
        </span>

        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 @2xl:w-[104px] @2xl:flex-col @2xl:items-start @2xl:shrink-0">
          <PaymentStatusBadge status={reg.paymentStatus} />
          {entered && <span className="text-xs text-muted-ink">{entered}</span>}
        </span>
        </span>
      </button>

      {canConfirm ? (
        <button
          type="button"
          disabled={busy || disabled}
          onClick={onConfirmPayment}
          className="h-12 shrink-0 cursor-pointer rounded-xl bg-butter px-3.5 text-sm font-bold text-ink transition-colors hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-60 @2xl:h-11"
        >
          {busy ? tCommon("processing") : t("confirmPayment")}
        </button>
      ) : (
        <ChevronRight className="mr-1.5 size-[18px] shrink-0 text-muted-ink" aria-hidden />
      )}
    </div>
  );
}
