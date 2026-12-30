"use client";

import { ChevronRight, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { PaymentStatusBadge } from "./PaymentStatusBadge";
import { RoleBadge } from "./RoleBadge";
import { SourceTag } from "./SourceTag";
import { ROW_BUTTON, ROW_NUMBER, ROW_SELECTED, ROW_SHELL, TABLE_GRID } from "./registration-table";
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
 * 報名狀況的一列：誰報名、買了什麼、付款了沒，點下去看明細。寬的時候是表格的一列，
 * 窄的時候（手機）是一張卡片；內容一律換行，不截斷。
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
  const refunded = reg.paymentStatus === "refunded";
  const amount = canManage && reg.totalAmount != null ? `$${reg.totalAmount.toLocaleString()}` : null;
  const coupon = canManage ? reg.couponCode : null;

  const missing = <span className="text-muted-ink">{t("notLeft")}</span>;
  const phone = reg.contactPhone && <span className="tabular-nums">{reg.contactPhone}</span>;
  const email = reg.contactEmail && <span className="wrap-anywhere">{reg.contactEmail}</span>;
  const status = (
    <>
      <PaymentStatusBadge status={reg.paymentStatus} className="@2xl:text-sm" />
      {entered && <span className="text-xs text-muted-ink">{entered}</span>}
    </>
  );
  const tickets = reg.itemLabels.map((label, i) => (
    <span key={i} className={cn("block break-words", refunded && "line-through")}>
      {label}
    </span>
  ));
  const confirmButton = (className: string) => (
    <button
      type="button"
      disabled={busy || disabled}
      onClick={onConfirmPayment}
      className={cn(
        "relative z-10 cursor-pointer rounded-xl bg-butter text-sm font-bold text-ink transition-colors hover:bg-butter-hover disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
    >
      {busy ? tCommon("processing") : t("confirmPayment")}
    </button>
  );

  return (
    <div className={cn(ROW_SHELL, selected && ROW_SELECTED)}>
      <button
        type="button"
        onClick={onSelect}
        aria-label={t("viewDetailAria", { name: reg.contactName })}
        className={ROW_BUTTON}
      />
      <div
        className={cn(
          "px-4 py-3 text-sm text-ink @2xl:min-h-[68px] @2xl:items-center",
          TABLE_GRID[canManage ? "admin" : "staff"]
        )}
      >
        {/* 表格的編號；卡片的編號跟姓名同一行 */}
        <span className={cn(ROW_NUMBER, "hidden @2xl:block")}>{`#${reg.number}`}</span>

        <div className="flex items-start justify-between gap-3 @2xl:block">
          <div className="flex min-w-0 gap-2.5 @2xl:block">
            <span className={cn(ROW_NUMBER, "shrink-0 leading-6 @2xl:hidden")}>{`#${reg.number}`}</span>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 text-base leading-6 font-bold break-words">{reg.contactName}</span>
                {sameAsContact && <RoleBadge role={reg.attendees[0].role} compact />}
                <SourceTag source={reg.source} />
                {reg.hidden && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-px text-[11px] font-bold text-amber-800">
                    <EyeOff className="size-3" />
                    <span>{t("hidden")}</span>
                  </span>
                )}
              </div>
              {!sameAsContact && reg.attendees.length > 0 && (
                <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[13px] text-muted-ink">
                  {reg.attendees.map((a) => (
                    <span key={a.id} className="inline-flex min-w-0 items-center gap-1.5">
                      <RoleBadge role={a.role} compact />
                      <span className="min-w-0 break-words">{a.name}</span>
                    </span>
                  ))}
                </div>
              )}
              {reg.receivedBy && (
                <span className="text-[13px] text-muted-ink">{t("receivedBy", { name: reg.receivedBy })}</span>
              )}
              {(phone || email) && (
                <div className="hidden flex-col text-[13px] text-muted-ink @2xl:flex @4xl:hidden">
                  {phone}
                  {email}
                </div>
              )}
            </div>
          </div>
          {/* 卡片：金額與付款狀況在右上角 */}
          <div className="flex shrink-0 flex-col items-end gap-0.5 @2xl:hidden">
            {amount && (
              <span className={cn("font-display text-base leading-6 font-bold", refunded && "line-through")}>
                {amount}
              </span>
            )}
            {status}
          </div>
        </div>

        <div className="hidden min-w-0 flex-col @4xl:flex @5xl:hidden">
          {phone}
          {email}
          {!phone && !email && missing}
        </div>
        <div className="hidden @5xl:block">{phone || missing}</div>
        <div className="hidden min-w-0 @5xl:block">{email || missing}</div>

        {/* 卡片的這幾行對齊姓名下方 */}
        <div className="mt-2 min-w-0 leading-snug @2xl:mt-0">
          {tickets}
          <div className="mt-1 flex flex-wrap gap-x-3 text-muted-ink @2xl:hidden">
            {phone}
            {coupon && <span className="wrap-anywhere">{coupon}</span>}
          </div>
        </div>

        {canManage && (
          <div className="hidden min-w-0 text-right @2xl:block">
            <span className={cn("block font-display text-base font-bold", refunded && "line-through")}>{amount}</span>
            {coupon && <span className="block text-xs text-muted-ink wrap-anywhere">{coupon}</span>}
          </div>
        )}
        <div className="hidden flex-col items-start gap-0.5 @2xl:flex">{status}</div>
        <div className="hidden justify-end @2xl:flex">
          {canConfirm ? (
            confirmButton("h-11 w-full")
          ) : (
            <ChevronRight className="size-[18px] text-muted-ink" aria-hidden />
          )}
        </div>

        {canConfirm && confirmButton("mt-3 h-11 w-full @2xl:hidden")}
      </div>
    </div>
  );
}
