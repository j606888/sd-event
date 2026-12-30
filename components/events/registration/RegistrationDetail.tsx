"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  Mail,
  MailCheck,
  Pencil,
  Phone,
  QrCode,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmActionDrawer } from "./ConfirmActionDrawer";
import { RefundDrawer, type RefundInput } from "./RefundDrawer";
import { PaymentStatusBadge } from "./PaymentStatusBadge";
import { RoleBadge } from "./RoleBadge";
import { FlagBadge } from "./FlagBadge";
import { CopyLinkButton } from "./CopyLinkButton";
import { SourceTag } from "./SourceTag";
import { formatClockTime, formatTimestamp } from "@/lib/format-event-date";
import { useReadOnly } from "@/hooks/use-session";
import { cn } from "@/lib/utils";
import { statusAfterUndoReject } from "@/lib/undo-reject";
import type { RegistrationDetailData } from "@/types/registration";

type RegistrationDetailProps = {
  /** 活動頁的網址 /events/19/12，給「複製連結」用 */
  path: string;
  registration: RegistrationDetailData;
  /**
   * 管理員為 true。驗票人員為 false：隱藏所有金額與付款操作，
   * 只留下報名內容與入場按鈕。
   */
  canManage?: boolean;
  /** 在所有符合條件的報名中的位置（0-based），跨頁 */
  currentIndex: number;
  /** 符合目前篩選的總筆數，非當前頁筆數 */
  totalCount: number;
  onBack: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onStatusUpdate: (status: "confirmed" | "rejected") => Promise<void>;
  onHiddenToggle?: (hidden: boolean) => Promise<void>;
  onCheckIn: (attendeeId: number) => Promise<void>;
  /** 取消入場（按錯人時用）；不給就不顯示 */
  onUndoCheckIn?: (attendeeId: number) => Promise<void>;
  onEdit?: () => void;
  onResendEmail?: () => Promise<void>;
  /** 標記為已退款／撤銷退款；不給就不顯示 */
  onRefund?: (input: RefundInput) => Promise<void>;
  onUndoRefund?: () => Promise<void>;
  /** 取消「已拒絕」（按錯時用）；不給就不顯示 */
  onUndoReject?: () => Promise<void>;
  /**
   * page：整頁明細，含返回與上一筆／下一筆（手機、平板）。
   * panel：桌機名單右側的窄欄，名單還在旁邊所以只留關閉鈕，內容改單欄。
   */
  layout?: "page" | "panel";
};

export function RegistrationDetailSkeleton({ onBack }: { onBack: () => void }) {
  const t = useTranslations("registration.detail");
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-2 text-gray-600 hover:text-gray-900">
          <ChevronLeft className="w-4 h-4" />
          <span className="text-sm">{t("backToList")}</span>
        </button>
        <div className="flex items-center gap-2">
          <Skeleton className="size-[34px] rounded-lg" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="size-[34px] rounded-lg" />
        </div>
      </div>
      <div className="space-y-2 border-b border-hairline pb-5">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.55fr)_minmax(280px,1fr)]">
        <div className="space-y-6">
          {[1, 2].map((i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-10 w-full rounded-lg" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    </div>
  );
}

const REFUND_METHOD_KEYS: Record<string, "bankTransfer" | "linePay" | "cash"> = {
  "Bank Transfer": "bankTransfer",
  "Line Pay": "linePay",
  Cash: "cash",
};

/** 區塊標題，整頁共用同一種字級與字重 */
function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="font-display text-sm font-bold text-ink">{children}</h3>;
}

/** 可點擊（撥號／寄信）＋ 一鍵複製的聯絡方式列 */
function ContactRow({
  icon: Icon,
  href,
  value,
  copyLabel,
}: {
  icon: React.ElementType;
  href: string;
  value: string;
  copyLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex items-center gap-3 rounded-lg bg-field px-3 py-2.5">
      <Icon className="size-4 shrink-0 text-gray-400" />
      <a
        href={href}
        className="min-w-0 flex-1 truncate text-sm font-medium text-brand-strong hover:text-ink hover:underline"
      >
        {value}
      </a>
      <button
        type="button"
        aria-label={copyLabel}
        onClick={() => {
          navigator.clipboard.writeText(value).then(() => setCopied(true));
        }}
        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-white text-gray-400 transition-colors hover:text-gray-600"
      >
        {copied ? (
          <Check className="size-3.5 text-emerald-600" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
    </div>
  );
}

export function RegistrationDetail({
  path,
  registration,
  canManage = true,
  currentIndex,
  totalCount,
  onBack,
  onPrevious,
  onNext,
  onStatusUpdate,
  onHiddenToggle,
  onCheckIn,
  onUndoCheckIn,
  onEdit,
  onResendEmail,
  onRefund,
  onUndoRefund,
  onUndoReject,
  layout = "page",
}: RegistrationDetailProps) {
  const isPanel = layout === "panel";
  const t = useTranslations("registration");
  const tCommon = useTranslations("common");
  const tDoor = useTranslations("events.door");
  const locale = useLocale();
  const readOnly = useReadOnly();
  const [updating, setUpdating] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);

  // 入場：per-attendee 的處理中狀態，避免整區一起 disabled
  const [checkingInId, setCheckingInId] = useState<number | null>(null);
  const [checkingInAll, setCheckingInAll] = useState(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const [undoingId, setUndoingId] = useState<number | null>(null);
  /** 入場一律先跳確認；記住是哪一位（null = 全部） */
  const [pendingCheckIn, setPendingCheckIn] = useState<
    { attendeeId: number | null } | null
  >(null);

  const [confirmPaymentOpen, setConfirmPaymentOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [hiddenConfirmOpen, setHiddenConfirmOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [undoRefundOpen, setUndoRefundOpen] = useState(false);
  const [undoRejectOpen, setUndoRejectOpen] = useState(false);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");
  const [resendError, setResendError] = useState<string | null>(null);

  const attendees = registration.attendees;
  const checkedInCount = attendees.filter((a) => a.checkedIn).length;
  const notCheckedIn = attendees.filter((a) => !a.checkedIn);
  const paymentConfirmed = registration.paymentStatus === "confirmed";
  const refunded = registration.paymentStatus === "refunded";
  const isAwaitingPayment =
    registration.paymentStatus === "pending" ||
    registration.paymentStatus === "reported";

  const runCheckIn = async (attendeeId: number | null) => {
    setCheckInError(null);
    const targets =
      attendeeId === null ? notCheckedIn.map((a) => a.id) : [attendeeId];
    if (attendeeId === null) setCheckingInAll(true);
    try {
      // 人數很少（一筆報名通常 1–4 人），依序送即可，不另開批次端點
      for (const id of targets) {
        setCheckingInId(id);
        await onCheckIn(id);
      }
    } catch (e) {
      setCheckInError(e instanceof Error ? e.message : t("detail.attendees.checkInFailed"));
    } finally {
      setCheckingInId(null);
      setCheckingInAll(false);
    }
  };

  const runUndoCheckIn = async (attendeeId: number) => {
    if (!onUndoCheckIn) return;
    setCheckInError(null);
    setUndoingId(attendeeId);
    try {
      await onUndoCheckIn(attendeeId);
    } catch (e) {
      setCheckInError(e instanceof Error ? e.message : t("detail.attendees.undoCheckInFailed"));
    } finally {
      setUndoingId(null);
    }
  };

  /** 按「入場」只打開確認，按了「確定入場」才寫入（與驗票入場、掃 QR Code 一致） */
  const requestCheckIn = (attendeeId: number | null) => setPendingCheckIn({ attendeeId });
  const pendingNames = notCheckedIn
    .filter((a) => pendingCheckIn?.attendeeId == null || a.id === pendingCheckIn.attendeeId)
    .map((a) => a.name)
    .join(tDoor("nameSeparator"));

  const handleConfirmPayment = async () => {
    setUpdating(true);
    try {
      await onStatusUpdate("confirmed");
    } finally {
      setUpdating(false);
    }
  };

  const handleResend = async () => {
    if (!onResendEmail) return;
    setResendState("sending");
    setResendError(null);
    try {
      await onResendEmail();
      setResendState("sent");
      setTimeout(() => setResendState("idle"), 2500);
    } catch (e) {
      setResendState("idle");
      setResendError(e instanceof Error ? e.message : t("detail.resendFailed"));
    }
  };

  const canResend = paymentConfirmed && !!registration.contactEmail;
  const sourceLabel =
    registration.source === "walk_in"
      ? t("detail.sourceWalkIn")
      : registration.source === "offline"
      ? t("detail.sourceOffline")
      : t("detail.sourceOnline");

  return (
    <div className="w-full space-y-6">
      {isPanel ? (
        <div className="-mb-2 flex items-center justify-between">
          <CopyLinkButton path={path} />
          <button
            type="button"
            onClick={onBack}
            aria-label={t("detail.closeDetail")}
            className="flex size-9 cursor-pointer items-center justify-center rounded-lg bg-field text-muted-ink transition-colors hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
      /* 前後筆導覽 */
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg py-1.5 pr-3 text-sm text-gray-600 transition-colors hover:text-ink"
        >
          <ChevronLeft className="size-4" />
          <span>{t("detail.backToList")}</span>
        </button>
        {/* 從網址直接打開、不在目前名單這一頁時，沒有前後筆可以切 */}
        {currentIndex >= 0 && (
        <div className="flex items-center gap-2">
          <button
            onClick={onPrevious}
            disabled={currentIndex <= 0}
            aria-label={t("detail.previous")}
            className="flex size-[34px] cursor-pointer items-center justify-center rounded-lg border border-hairline bg-white text-gray-500 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-[84px] text-center font-display text-[13px] tabular-nums text-gray-600">
            {t("detail.position", { current: currentIndex + 1, total: totalCount })}
          </span>
          <button
            onClick={onNext}
            disabled={currentIndex >= totalCount - 1}
            aria-label={t("detail.next")}
            className="flex size-[34px] cursor-pointer items-center justify-center rounded-lg border border-hairline bg-white text-gray-500 transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        )}
      </div>
      )}

      {/* 標題 + 主要動作 */}
      <div
        className={cn(
          "flex flex-col gap-4 border-b border-hairline pb-5",
          !isPanel && "sm:flex-row sm:items-start sm:justify-between"
        )}
      >
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
            <span className="font-display text-xl font-bold text-muted-ink tabular-nums">
              {`#${registration.number}`}
            </span>
            <h2 className="font-display text-xl font-bold text-ink">
              {registration.contactName}
            </h2>
            <SourceTag source={registration.source} />
            <PaymentStatusBadge status={registration.paymentStatus} />
            {registration.hidden && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                <EyeOff className="size-3" />
                <span>{t("detail.hidden")}</span>
              </span>
            )}
          </div>
          <div className="font-display text-sm tabular-nums text-gray-600">
            {canManage && registration.totalAmount != null
              ? t("detail.summaryWithAmount", {
                  count: attendees.length,
                  amount: registration.totalAmount.toLocaleString(),
                  source: sourceLabel,
                  time: formatTimestamp(registration.createdAt, locale),
                })
              : t("detail.summary", {
                  count: attendees.length,
                  source: sourceLabel,
                  time: formatTimestamp(registration.createdAt, locale),
                })}
          </div>
          {registration.receivedBy && (
            <p className="mt-1 text-[15px] font-semibold text-ink">
              {t("detail.receivedBy", { name: registration.receivedBy })}
            </p>
          )}
          {!isPanel && <CopyLinkButton path={path} className="-mb-2" />}
        </div>

        {!readOnly && canManage && (
          <div className="flex shrink-0 items-center gap-2">
            {registration.paymentStatus === "rejected" && onUndoReject && (
              <Button
                type="button"
                onClick={() => setUndoRejectOpen(true)}
                className="h-[38px] gap-1.5 bg-brand px-3.5 font-semibold text-ink hover:bg-brand-hover"
              >
                <Undo2 className="size-4" />
                <span>{t("detail.undoReject")}</span>
              </Button>
            )}
            {isAwaitingPayment ? (
              <Button
                type="button"
                disabled={updating}
                onClick={() => {
                  // 已回報付款的直接送出；完全沒回報的先確認一次
                  if (registration.paymentStatus === "pending") {
                    setConfirmPaymentOpen(true);
                  } else {
                    void handleConfirmPayment();
                  }
                }}
                className="h-[38px] gap-2 bg-butter px-4 text-sm font-semibold text-ink hover:bg-butter-hover"
              >
                <CheckCircle2 className="size-4" />
                <span>{updating ? tCommon("processing") : t("detail.confirmPayment")}</span>
              </Button>
            ) : (
              onEdit && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onEdit}
                  className="h-[38px] gap-1.5 px-3.5"
                >
                  <Pencil className="size-4" />
                  <span>{tCommon("edit")}</span>
                </Button>
              )
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  aria-label={t("detail.moreActions")}
                  className="size-[38px] bg-field p-0"
                >
                  <Ellipsis className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {isAwaitingPayment && onEdit && (
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil />
                    <span>{t("detail.editRegistration")}</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  disabled={!canResend || resendState === "sending"}
                  onSelect={(e) => {
                    e.preventDefault();
                    void handleResend();
                  }}
                >
                  <MailCheck />
                  <span>
                    {resendState === "sending"
                      ? t("detail.resending")
                      : resendState === "sent"
                      ? t("detail.resent")
                      : t("detail.resendConfirmation")}
                  </span>
                </DropdownMenuItem>
                {/* 線下報名沒有 QR Code */}
                {registration.source !== "offline" && (
                <DropdownMenuItem
                  onSelect={() =>
                    window.open(
                      `/entry-voucher/${registration.registrationKey}`,
                      "_blank",
                      "noopener"
                    )
                  }
                >
                  <QrCode />
                  <span>{t("detail.viewEntryPass")}</span>
                </DropdownMenuItem>
                )}
                {onHiddenToggle && (
                  <DropdownMenuItem onSelect={() => setHiddenConfirmOpen(true)}>
                    {registration.hidden ? <Eye /> : <EyeOff />}
                    <span>{registration.hidden ? t("detail.unhide") : t("detail.hide")}</span>
                  </DropdownMenuItem>
                )}
                {paymentConfirmed && onRefund && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setRefundOpen(true)}>
                      <Undo2 />
                      <span>{t("detail.markRefunded")}</span>
                    </DropdownMenuItem>
                  </>
                )}
                {registration.paymentStatus !== "rejected" && !refunded && (
                  <>
                    {!(paymentConfirmed && onRefund) && <DropdownMenuSeparator />}
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setRejectOpen(true)}
                    >
                      <X />
                      <span>{t("detail.rejectPayment")}</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {resendError && <p className="text-sm text-red-500">{resendError}</p>}

      {/* 退款紀錄 */}
      {refunded && (
        <section className="space-y-3 rounded-xl border border-card-border bg-paper p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <Undo2 className="size-4 text-leader" />
            <span>
              {canManage && registration.totalAmount != null
                ? t("detail.refundRecord.refundedAmount", {
                    amount: registration.totalAmount.toLocaleString(),
                  })
                : t("refunded")}
            </span>
          </div>
          <div className="grid grid-cols-[64px_1fr] gap-x-3 gap-y-1.5 text-sm">
            {registration.refundedAt && (
              <>
                <span className="text-muted-ink">{t("detail.refundRecord.date")}</span>
                <span className="text-ink">{formatTimestamp(registration.refundedAt, locale)}</span>
              </>
            )}
            {registration.refundMethod && (
              <>
                <span className="text-muted-ink">{t("detail.refundRecord.method")}</span>
                <span className="text-ink">
                  {REFUND_METHOD_KEYS[registration.refundMethod]
                    ? t(`refundMethod.${REFUND_METHOD_KEYS[registration.refundMethod]}`)
                    : registration.refundMethod}
                </span>
              </>
            )}
            {registration.refundedByName && (
              <>
                <span className="text-muted-ink">{t("detail.refundRecord.handledBy")}</span>
                <span className="text-ink">{registration.refundedByName}</span>
              </>
            )}
            {registration.refundNote && (
              <>
                <span className="text-muted-ink">{t("detail.refundRecord.note")}</span>
                <span className="min-w-0 break-words text-ink">{registration.refundNote}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5 text-[13px] text-muted-ink">
            <span>{t("detail.refundRecord.excluded")}</span>
            {!readOnly && canManage && onUndoRefund && (
              <button
                type="button"
                onClick={() => setUndoRefundOpen(true)}
                className="h-9 cursor-pointer font-semibold text-brand-strong underline underline-offset-2 hover:text-ink"
              >
                {t("detail.refundRecord.undo")}
              </button>
            )}
          </div>
        </section>
      )}

      {/* 雙欄：左邊是要操作的，右邊是要核對的 */}
      <div
        className={cn(
          "grid gap-8",
          !isPanel && "md:grid-cols-[minmax(0,1.55fr)_minmax(280px,1fr)]"
        )}
      >
        <div className="space-y-7">
          {/* 聯絡人 */}
          <section className="space-y-3">
            <SectionHeading>{t("detail.contact.heading")}</SectionHeading>
            {registration.contactPhone || registration.contactEmail ? (
              <div className="space-y-1.5">
                {registration.contactPhone && (
                  <ContactRow
                    icon={Phone}
                    href={`tel:${registration.contactPhone}`}
                    value={registration.contactPhone}
                    copyLabel={t("detail.contact.copyPhone")}
                  />
                )}
                {registration.contactEmail && (
                  <ContactRow
                    icon={Mail}
                    href={`mailto:${registration.contactEmail}`}
                    value={registration.contactEmail}
                    copyLabel={t("detail.contact.copyEmail")}
                  />
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-400">{t("detail.contact.none")}</p>
            )}
          </section>

          {/* 參與者 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <SectionHeading>
                <span>{t("detail.attendees.heading")}</span>{" "}
                <span className="font-display text-xs font-medium tabular-nums text-gray-400">
                  {t("detail.attendees.checkedInCount", {
                    checkedIn: checkedInCount,
                    total: attendees.length,
                  })}
                </span>
              </SectionHeading>
              {!readOnly && !refunded && notCheckedIn.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={checkingInAll}
                  onClick={() => requestCheckIn(null)}
                  className="gap-1.5"
                >
                  <Check className="size-3.5" />
                  <span>{checkingInAll ? tCommon("processing") : t("detail.attendees.checkInAll")}</span>
                </Button>
              )}
            </div>

            <div className="space-y-1.5">
              {attendees.map((attendee) => (
                <div
                  key={attendee.id}
                  className="flex items-center gap-2.5 rounded-lg bg-field py-1.5 pl-3 pr-1.5"
                >
                  <span className="truncate text-sm font-medium text-ink">
                    {attendee.name}
                  </span>
                  <RoleBadge role={attendee.role} compact={isPanel} />
                  {registration.attendeeFlagLabel && attendee.flagged && (
                    <FlagBadge label={registration.attendeeFlagLabel} />
                  )}
                  <span className="flex-1" />
                  {attendee.checkedIn ? (
                    <>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-strong">
                        <Check className="size-3" strokeWidth={3} />
                        <span>{t("checkedIn")}</span>
                        {attendee.checkedInAt && (
                          <span className="font-display tabular-nums">
                            {formatClockTime(attendee.checkedInAt)}
                          </span>
                        )}
                      </span>
                      {!readOnly && onUndoCheckIn && (
                        <button
                          type="button"
                          disabled={undoingId === attendee.id}
                          onClick={() => void runUndoCheckIn(attendee.id)}
                          className="h-9 shrink-0 cursor-pointer rounded-md px-2 text-xs text-muted-ink underline underline-offset-2 transition-colors hover:text-ink disabled:opacity-50"
                        >
                          {undoingId === attendee.id
                            ? tCommon("processing")
                            : t("detail.attendees.undoCheckIn")}
                        </button>
                      )}
                    </>
                  ) : readOnly ? (
                    <span className="shrink-0 pr-1.5 text-xs text-gray-400">
                      {t("detail.attendees.notCheckedIn")}
                    </span>
                  ) : refunded ? (
                    <span className="flex h-11 shrink-0 items-center rounded-md border border-dashed border-card-border px-3 text-xs text-muted-ink">
                      {t("detail.attendees.refundedNoCheckIn")}
                    </span>
                  ) : (
                    <Button
                      type="button"
                      disabled={checkingInId === attendee.id || checkingInAll}
                      onClick={() => requestCheckIn(attendee.id)}
                      className="h-11 shrink-0 gap-1.5 bg-brand px-5 text-sm font-bold text-ink hover:bg-brand-hover"
                    >
                      <Check className="size-4" />
                      <span>{checkingInId === attendee.id ? tCommon("processing") : t("checkIn")}</span>
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {checkInError && <p className="text-sm text-red-500">{checkInError}</p>}
          </section>

          {/* 報名項目 */}
          <section className="space-y-3">
            <SectionHeading>{t("itemsHeading")}</SectionHeading>
            <div className="space-y-2.5 text-sm">
              {registration.purchaseItems && registration.purchaseItems.length > 0
                ? registration.purchaseItems.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3">
                      <span className="text-gray-900">
                        {item.name}
                        {item.tierName && (
                          <span className="ml-1.5 text-xs text-gray-400">
                            {t("tierSuffix", { tier: item.tierName })}
                          </span>
                        )}
                      </span>
                      {canManage && item.amount != null && (
                        <span className="font-display tabular-nums text-gray-900">
                          {item.amount.toLocaleString()}
                        </span>
                      )}
                    </div>
                  ))
                : registration.purchaseItem && (
                    <div className="flex justify-between gap-3">
                      <span className="text-gray-900">
                        {registration.purchaseItem.name}
                      </span>
                      {canManage && registration.purchaseItem.amount != null && (
                        <span className="font-display tabular-nums text-gray-900">
                          {registration.purchaseItem.amount.toLocaleString()}
                        </span>
                      )}
                    </div>
                  )}

              {canManage && (registration.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">
                    <span>{t("detail.items.couponCode")}</span>
                    {registration.couponCode && (
                      <span className="ml-1.5 font-display font-semibold text-gray-900">
                        {registration.couponCode}
                      </span>
                    )}
                  </span>
                  <span className="font-display tabular-nums text-brand-strong">
                    −{registration.discountAmount!.toLocaleString()}
                  </span>
                </div>
              )}

              {canManage && registration.totalAmount != null && (
                <div className="flex justify-between gap-3 border-t border-hairline pt-2.5">
                  <span className="text-gray-500">{t("detail.items.totalDue")}</span>
                  <span className="font-display font-bold tabular-nums text-ink">
                    {(registration.discountAmount ?? 0) > 0 && (
                      <span className="mr-2 font-normal text-gray-400 line-through">
                        {(
                          registration.totalAmount + (registration.discountAmount ?? 0)
                        ).toLocaleString()}
                      </span>
                    )}
                    <span>{`NT$${registration.totalAmount.toLocaleString()}`}</span>
                  </span>
                </div>
              )}

              {canManage && refunded && registration.totalAmount != null && (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500">{t("refunded")}</span>
                    <span className="font-display tabular-nums text-leader">
                      −NT${registration.totalAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-ink">{t("detail.items.netReceived")}</span>
                    <span className="font-display font-bold tabular-nums text-ink">NT$0</span>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>

        {/* 右欄：核對用 */}
        <div className="space-y-7">
          <section className="space-y-3">
            <SectionHeading>{t("detail.payment.heading")}</SectionHeading>
            <div className="space-y-2 text-sm">
              <div className="flex gap-3">
                <span className="w-14 shrink-0 text-gray-400">{t("detail.payment.method")}</span>
                <span className="text-gray-900">
                  {registration.paymentMethod === "Cash"
                    ? t("detail.payment.cash")
                    : registration.paymentMethod || t("detail.payment.unspecified")}
                </span>
              </div>
              {registration.paymentNote && (
                <div className="flex gap-3">
                  <span className="w-14 shrink-0 text-gray-400">{t("detail.payment.note")}</span>
                  <span className="min-w-0 break-words text-gray-900">
                    {registration.paymentNote}
                  </span>
                </div>
              )}
            </div>
          </section>

          {registration.paymentScreenshotUrl && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <SectionHeading>{t("detail.payment.proofHeading")}</SectionHeading>
                <a
                  href={registration.paymentScreenshotUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-strong hover:text-ink"
                >
                  <ExternalLink className="size-3.5" />
                  <span>{t("detail.payment.original")}</span>
                </a>
              </div>
              <button
                type="button"
                onClick={() => setImagePreviewOpen(true)}
                className="relative aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-lg border border-hairline bg-gray-100"
              >
                <Image
                  src={registration.paymentScreenshotUrl}
                  alt={t("detail.payment.screenshotAlt")}
                  fill
                  className="object-contain"
                />
              </button>
            </section>
          )}
        </div>
      </div>

      {/* 未回報付款就要確認收款 */}
      <ConfirmActionDrawer
        open={confirmPaymentOpen}
        onClose={() => setConfirmPaymentOpen(false)}
        title={t("detail.confirmPaymentDrawer.title")}
        description={t(
          registration.contactEmail
            ? "detail.confirmPaymentDrawer.description"
            : "detail.confirmPaymentDrawer.descriptionNoEmail"
        )}
        summary={
          <div className="flex items-center justify-between gap-3">
            <span className="text-gray-600">
              {t("detail.confirmPaymentDrawer.summary", {
                name: registration.contactName,
                count: attendees.length,
              })}
            </span>
            {registration.totalAmount != null && (
              <span className="font-display font-bold tabular-nums text-ink">
                {`NT$${registration.totalAmount.toLocaleString()}`}
              </span>
            )}
          </div>
        }
        confirmLabel={t("detail.confirmPaymentDrawer.confirm")}
        pendingLabel={tCommon("processing")}
        onConfirm={handleConfirmPayment}
      />

      {/* 拒絕付款 */}
      <ConfirmActionDrawer
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={t("detail.rejectDrawer.title")}
        description={t("detail.rejectDrawer.description")}
        confirmLabel={t("detail.rejectDrawer.confirm")}
        pendingLabel={tCommon("processing")}
        destructive
        onConfirm={() => onStatusUpdate("rejected")}
      />

      {/* 取消已拒絕 */}
      <ConfirmActionDrawer
        open={undoRejectOpen}
        onClose={() => setUndoRejectOpen(false)}
        title={t("detail.undoRejectDrawer.title")}
        description={t(`detail.undoRejectDrawer.${statusAfterUndoReject(registration)}`)}
        summary={registration.hidden ? t("detail.undoRejectDrawer.alsoUnhide") : undefined}
        confirmLabel={t("detail.undoRejectDrawer.confirm")}
        pendingLabel={tCommon("processing")}
        onConfirm={async () => {
          if (onUndoReject) await onUndoReject();
        }}
      />

      {/* 標記退款 */}
      {onRefund && registration.totalAmount != null && (
        <RefundDrawer
          open={refundOpen}
          onClose={() => setRefundOpen(false)}
          contactName={registration.contactName}
          contactEmail={registration.contactEmail}
          attendeeCount={attendees.length}
          totalAmount={registration.totalAmount}
          onConfirm={onRefund}
        />
      )}

      {/* 撤銷退款 */}
      <ConfirmActionDrawer
        open={undoRefundOpen}
        onClose={() => setUndoRefundOpen(false)}
        title={t("detail.undoRefundDrawer.title")}
        description={t("detail.undoRefundDrawer.description")}
        confirmLabel={t("detail.undoRefundDrawer.confirm")}
        pendingLabel={tCommon("processing")}
        onConfirm={async () => {
          if (onUndoRefund) await onUndoRefund();
        }}
      />

      {/* 隱藏／取消隱藏 */}
      <ConfirmActionDrawer
        open={hiddenConfirmOpen}
        onClose={() => setHiddenConfirmOpen(false)}
        title={
          registration.hidden
            ? t("detail.hiddenDrawer.unhideTitle")
            : t("detail.hiddenDrawer.hideTitle")
        }
        description={
          registration.hidden
            ? t("detail.hiddenDrawer.unhideDescription")
            : t("detail.hiddenDrawer.hideDescription")
        }
        confirmLabel={registration.hidden ? t("detail.unhide") : t("detail.hide")}
        pendingLabel={tCommon("processing")}
        onConfirm={async () => {
          if (onHiddenToggle) await onHiddenToggle(!registration.hidden);
        }}
      />

      {/* 入場前確認；未確認收款時多提醒一句 */}
      <ConfirmActionDrawer
        open={pendingCheckIn !== null}
        onClose={() => setPendingCheckIn(null)}
        title={t(paymentConfirmed ? "detail.checkInDrawer.title" : "detail.unpaidCheckInDrawer.title")}
        description={t(
          paymentConfirmed ? "detail.checkInDrawer.description" : "detail.unpaidCheckInDrawer.description"
        )}
        summary={pendingNames}
        confirmLabel={paymentConfirmed ? tDoor("sheet.confirm") : t("detail.unpaidCheckInDrawer.confirm")}
        pendingLabel={tCommon("processing")}
        onConfirm={async () => {
          const target = pendingCheckIn;
          setPendingCheckIn(null);
          if (target) await runCheckIn(target.attendeeId);
        }}
      />

      {/* 付款截圖 lightbox */}
      {imagePreviewOpen && registration.paymentScreenshotUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setImagePreviewOpen(false)}
        >
          <button
            type="button"
            onClick={() => setImagePreviewOpen(false)}
            className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
            aria-label={tCommon("close")}
          >
            <X className="size-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={registration.paymentScreenshotUrl}
              alt={t("detail.payment.screenshotAlt")}
              className="max-h-[90vh] max-w-[90vw] rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
