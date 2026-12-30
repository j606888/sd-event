"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { RoleBadge } from "@/components/events/registration/RoleBadge";
import { PaymentStatusBadge } from "@/components/events/registration/PaymentStatusBadge";
import { cn } from "@/lib/utils";
import type { Registration } from "@/types/registration";

type CheckInSheetProps = {
  /** 名單搜尋與掃 QR Code 共用，只取兩邊都有的欄位 */
  registration: Pick<
    Registration,
    "contactName" | "totalAmount" | "paymentStatus" | "itemSummary" | "attendees"
  > &
    Partial<Pick<Registration, "number" | "receivedBy">>;
  /** 管理員為 true：看得到金額，也能順手確認收款 */
  canManage: boolean;
  onClose: () => void;
  onConfirm: (attendeeIds: number[], markPaid: boolean) => Promise<void>;
  /** 管理員才有：跳到報名明細看轉帳截圖 */
  onViewDetail?: () => void;
};

/**
 * 入場前的最後確認：是誰、幾個人、要不要收錢。
 * 名單上按「入場」、或掃到 QR Code 都只會打開這裡，按了「確定入場」才真的寫入。
 * 開一筆就掛載一次（呼叫端給 key），勾選狀態不會留到下一個人。
 */
export function CheckInSheet({
  registration: reg,
  canManage,
  onClose,
  onConfirm,
  onViewDetail,
}: CheckInSheetProps) {
  const t = useTranslations("events.door");
  const tCommon = useTranslations("common");
  const waiting = reg.attendees.filter((a) => !a.checkedIn);
  const [selected, setPicked] = useState<number[]>(() => waiting.map((a) => a.id));
  // 送到一半失敗時，已經入場的人會從 waiting 消失，不要再算進去
  const picked = selected.filter((id) => waiting.some((a) => a.id === id));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const multiple = waiting.length > 1;
  const paid = reg.paymentStatus === "confirmed";
  const reported = reg.paymentStatus === "reported";
  const amount = reg.totalAmount != null ? `NT$ ${reg.totalAmount.toLocaleString()}` : null;

  const submit = async (markPaid: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(picked, markPaid);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("checkInFailed"));
      setSubmitting(false);
    }
  };

  const subtitle = !paid
    ? reported
      ? t("sheet.reported")
      : t("sheet.unpaid")
    : multiple
      ? t("sheet.whoArrived", { count: waiting.length })
      : t("sheet.confirmOne");

  const primaryLabel = submitting
    ? tCommon("processing")
    : picked.length === 0
      ? t("sheet.pickSomeone")
      : !paid && canManage
        ? reported
          ? t("sheet.confirmReported")
          : t("sheet.confirmCash", { amount: amount ?? "" })
        : !paid
          ? t("sheet.confirmUnpaidStaff")
          : picked.length > 1
            ? t("sheet.confirmCount", { count: picked.length })
            : t("sheet.confirm");

  const disabled = submitting || picked.length === 0;
  const quiet =
    "h-12 w-full cursor-pointer rounded-xl text-[15px] font-semibold text-muted-ink hover:bg-field disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <Drawer
      open
      onClose={submitting ? () => {} : onClose}
      title={multiple ? reg.contactName : (waiting[0]?.name ?? reg.contactName)}
      footer={
        <div className="flex flex-col gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => void submit(!paid && canManage)}
            className={cn(
              "min-h-14 w-full cursor-pointer rounded-2xl px-4 py-2 text-lg font-bold text-ink transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              paid ? "bg-brand hover:bg-brand-hover" : "bg-butter hover:bg-butter-hover"
            )}
          >
            {primaryLabel}
          </button>
          {!paid && canManage && (
            <button type="button" disabled={disabled} onClick={() => void submit(false)} className={quiet}>
              {t("sheet.payLater")}
            </button>
          )}
          <button type="button" disabled={submitting} onClick={onClose} className={quiet}>
            {tCommon("cancel")}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[15px] text-muted-ink">{subtitle}</p>
          <span className="flex items-center gap-2">
            {reg.number != null && (
              <span className="font-display text-[15px] font-bold text-muted-ink tabular-nums">{`#${reg.number}`}</span>
            )}
            {!multiple && waiting[0] && <RoleBadge role={waiting[0].role} />}
          </span>
        </div>

        {multiple && (
          <div className="flex flex-col gap-2">
            {waiting.map((a) => {
              const on = picked.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={submitting}
                  onClick={() =>
                    setPicked((prev) => (on ? prev.filter((id) => id !== a.id) : [...prev, a.id]))
                  }
                  className={cn(
                    "flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 text-left",
                    on ? "border-brand bg-brand-soft" : "border-card-border bg-white"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-md border-2",
                      on ? "border-ink bg-ink text-white" : "border-gray-400 bg-white"
                    )}
                    aria-hidden
                  >
                    {on && <Check className="size-4" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1 text-[17px] font-bold break-words text-ink">{a.name}</span>
                  <RoleBadge role={a.role} />
                </button>
              );
            })}
          </div>
        )}

        {!paid && canManage && amount && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-butter-soft px-4 py-3 text-butter-ink">
            <span className="text-[15px] font-semibold">
              {reported ? t("sheet.reportedAmount") : t("sheet.cashDue")}
            </span>
            <span className="font-display text-[28px] font-bold tabular-nums">{amount}</span>
          </div>
        )}
        {!paid && !canManage && (
          <p className="rounded-2xl bg-butter-soft px-4 py-3 text-[15px] font-medium text-butter-ink">
            {t("sheet.askOrganizer")}
          </p>
        )}

        <dl className="rounded-2xl bg-paper px-4 text-[15px]">
          {reg.receivedBy && (
            <div className="flex justify-between gap-4 border-b border-hairline py-3">
              <dt className="shrink-0 text-muted-ink">{t("sheet.receivedBy")}</dt>
              <dd className="text-right font-semibold text-ink">{reg.receivedBy}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-3">
            <dt className="shrink-0 text-muted-ink">{t("sheet.ticket")}</dt>
            <dd className="text-right font-semibold text-ink">{reg.itemSummary || "—"}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-hairline py-3">
            <dt className="shrink-0 text-muted-ink">{t("sheet.payment")}</dt>
            <dd>
              <PaymentStatusBadge status={reg.paymentStatus} />
            </dd>
          </div>
        </dl>

        {onViewDetail && (
          <button
            type="button"
            disabled={submitting}
            onClick={onViewDetail}
            className="min-h-11 cursor-pointer self-start text-sm font-semibold text-brand-strong underline underline-offset-4"
          >
            {reported ? t("sheet.viewTransfer") : t("sheet.viewDetail")}
          </button>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </Drawer>
  );
}
