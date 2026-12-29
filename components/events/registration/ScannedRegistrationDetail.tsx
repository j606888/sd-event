"use client";

import { ChevronLeft, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PaymentStatusBadge } from "./PaymentStatusBadge";
import { RoleBadge } from "./RoleBadge";
import { FlagBadge } from "./FlagBadge";
import type { ScannedRegistration } from "@/types/registration";

type ScannedRegistrationDetailProps = {
  registration: ScannedRegistration;
  /**
   * 管理員為 true，掃碼後顯示金額。驗票人員為 false：只顯示報名內容與付款狀態。
   * 付款狀態一定要留著 —— 門口靠它判斷未付款要不要放行。
   */
  canSeeMoney?: boolean;
  onBack: () => void;
  /** 打開入場確認畫面；真正寫入要等按下「確定入場」 */
  onRequestCheckIn: () => void;
};

export function ScannedRegistrationDetail({
  registration,
  canSeeMoney = true,
  onBack,
  onRequestCheckIn,
}: ScannedRegistrationDetailProps) {
  const t = useTranslations("registration");
  const tDoor = useTranslations("events.door");
  const { attendees } = registration;
  const attendeeCount = attendees.length;
  const waiting = attendees.filter((a) => !a.checkedIn).length;
  const refunded = registration.paymentStatus === "refunded";
  const allCheckedIn = waiting === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="text-sm">{t("scan.backToScanner")}</span>
        </button>
      </div>

      {/* Summary */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {registration.contactName}
            </h2>
            <div className="text-sm text-gray-600 mt-1">
              {canSeeMoney && registration.totalAmount != null
                ? t("scan.peopleWithAmount", {
                    count: attendeeCount,
                    amount: registration.totalAmount.toLocaleString(),
                  })
                : t("scan.people", { count: attendeeCount })}
            </div>
            <div className="mt-2">
              <PaymentStatusBadge status={registration.paymentStatus} />
            </div>
          </div>
          {allCheckedIn && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-100 rounded-full text-xs font-medium text-green-700">
              <CheckCircle2 className="w-3 h-3" />
              <span>{t("scan.allCheckedIn")}</span>
            </div>
          )}
        </div>
      </div>

      {refunded && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {t("scan.refundedWarning")}
        </div>
      )}

      {/* Registration Item */}
      {(registration.purchaseItems && registration.purchaseItems.length > 0) || registration.purchaseItem ? (
        <div className="space-y-2">
          <h3 className="font-semibold text-gray-900">{t("itemsHeading")}</h3>
          {registration.purchaseItems && registration.purchaseItems.length > 0 ? (
            // Multiple purchase items
            <div className="space-y-1">
              {registration.purchaseItems.map((item) => (
                <div key={item.id} className="text-sm text-gray-900">
                  {canSeeMoney && item.amount != null
                    ? `${item.name} $${item.amount}`
                    : item.name}
                </div>
              ))}
            </div>
          ) : registration.purchaseItem ? (
            // Single purchase item (backward compatibility)
            <div className="text-sm text-gray-900">
              {registration.purchaseItem.name}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Participants */}
      <div className="space-y-3">
        <h3 className="font-semibold text-gray-900">{t("scan.attendeesHeading")}</h3>
        <div className="space-y-2">
          {attendees.map((attendee) => (
            <div
              key={attendee.id}
              className="flex items-center justify-between p-3 rounded-lg bg-gray-50 border border-gray-200"
            >
              <div className="flex items-center gap-2">
                <span className="text-gray-900 font-medium">• {attendee.name}</span>
                <RoleBadge role={attendee.role} />
                {registration.attendeeFlagLabel && attendee.flagged && (
                  <FlagBadge label={registration.attendeeFlagLabel} />
                )}
              </div>
              {attendee.checkedIn ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-100 rounded-full text-xs font-medium text-green-700">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{t("checkedIn")}</span>
                </div>
              ) : refunded ? (
                <span className="text-xs text-muted-ink">{t("refunded")}</span>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {waiting > 0 && !refunded && (
          <Button
            type="button"
            onClick={onRequestCheckIn}
            className="h-14 w-full rounded-2xl bg-brand text-lg font-bold text-ink hover:bg-brand-hover"
          >
            {waiting > 1 ? tDoor("checkInCount", { count: waiting }) : tDoor("checkIn")}
          </Button>
        )}
        <Button
          type="button"
          variant={allCheckedIn || refunded ? "default" : "outline"}
          onClick={onBack}
          className="h-12 w-full rounded-xl text-[15px] font-semibold"
        >
          {t("scan.next")}
        </Button>
      </div>
    </div>
  );
}
