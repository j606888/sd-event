"use client";

import Image from "next/image";
import Link from "next/link";
import { Clock, MapPin, Wallet, Users, DollarSign } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SimpleIcon } from "@/components/ui/simple-icon";
import { PublicLanguageBar } from "@/components/layout/PublicLanguageBar";
import { getEventPeriodLines } from "@/lib/format-event-date";
import { ItemSchedule } from "./ItemSchedule";
import { hasItemSchedule, scheduleReplacesEventInfo } from "@/lib/item-schedule";
import { isRenderableImageSrc } from "@/lib/utils";
import { siInstagram, siFacebook } from "simple-icons";
import { PendingPaymentHeader } from "./headers/PendingPaymentHeader";
import { ReportedPaymentHeader } from "./headers/ReportedPaymentHeader";
import { ConfirmedPaymentHeader } from "./headers/ConfirmedPaymentHeader";
import { RejectedPaymentHeader } from "./headers/RejectedPaymentHeader";
import { RefundedPaymentHeader } from "./headers/RefundedPaymentHeader";
import type { RegistrationSuccessPageProps } from "@/types/registration";

export function RegistrationSuccessPage({
  event,
  registration,
  registrationKey,
  paymentStatus,
}: RegistrationSuccessPageProps) {
  const t = useTranslations("myRegistration.status");
  const locale = useLocale();
  const periodLines = getEventPeriodLines(event.startAt, event.endAt, locale);
  const replaces = scheduleReplacesEventInfo(event.scheduleItems ?? []);
  const participantsText = registration.participants
    .map((p) => p.name)
    .join(t("nameSeparator"));
  const discountAmount = registration.discountAmount ?? 0;
  // totalAmount 為實付（已折扣）金額；有折扣時另示原價
  const originalAmount = Number(registration.totalAmount) + discountAmount;

  const renderHeader = () => {
    switch (paymentStatus) {
      case "confirmed":
        return <ConfirmedPaymentHeader />;
      case "reported":
        return <ReportedPaymentHeader />;
      case "rejected":
        return <RejectedPaymentHeader />;
      case "refunded":
        return <RefundedPaymentHeader />;
      default:
        return <PendingPaymentHeader />;
    }
  };

  return (
    <div className="">
      <div className="mx-auto max-w-lg">
        {/* 這頁沒有 bg-paper 外框與白卡，語言切換跟內容一樣左右留 px-4 */}
        <div className="px-4 pt-4">
          <PublicLanguageBar />
        </div>
        {renderHeader()}

        <div className="px-4 space-y-4 pb-4 bg-white border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">{event.title}</h2>

          <div className="space-y-3">
            {/* 課表每一堂都有自己的時間（場地）時，活動本身的時間（場地）不適用，改看下方課表 */}
            {!replaces.time && (
              <div className="flex items-center gap-4">
                <Clock className="w-6 h-6 text-gray-500 " />
                <div>
                  <div className="text-gray-900 text-[15px]">{periodLines[0]}</div>
                  <div className="text-gray-900 text-[15px]">{periodLines[1]}</div>
                </div>
              </div>
            )}

            {event.location && !replaces.location && (
              <div className="flex items-center gap-4">
                <MapPin className="w-6 h-6 text-gray-500 " />
                <div className="flex-1">
                  <div className="text-gray-900">{event.location.name}</div>
                  {event.location.address && (
                    <div className="text-gray-500 text-[15px]">
                      {event.location.address}
                    </div>
                  )}
                </div>
                {event.location.googleMapUrl && (
                  <a
                    href={event.location.googleMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-brand-strong mt-1 inline-block"
                  >
                    {t("directions")}
                  </a>
                )}
              </div>
            )}

            {hasItemSchedule(event.scheduleItems ?? []) && (
              <div className="space-y-2 rounded-lg border border-gray-100 p-3">
                <div className="text-sm text-gray-500">{t("yourClasses")}</div>
                <ItemSchedule
                  items={event.scheduleItems ?? []}
                  eventLocation={event.location}
                  highlightToday
                />
              </div>
            )}

            {/* Selected Plan */}
            {registration.selectedPlan && (
              <div className="flex items-center gap-4">
                <Wallet className="w-6 h-6 text-gray-500 " />
                <div>
                  <div className="text-sm text-gray-500">{t("ticket")}</div>
                  <div className="text-gray-900">
                    {`${registration.selectedPlan.name} $${registration.selectedPlan.amount}`}
                  </div>
                </div>
              </div>
            )}

            {/* Participants */}
            {registration.participants.length > 0 && (
              <div className="flex items-center gap-4">
                <Users className="w-6 h-6 text-gray-500 " />
                <div>
                  <div className="text-sm text-gray-500">{t("attendees")}</div>
                  <div className="text-gray-900">{participantsText}</div>
                </div>
              </div>
            )}

            {/* Coupon discount */}
            {discountAmount > 0 && (
              <div className="flex items-center gap-4">
                <DollarSign className="w-6 h-6 text-gray-500 " />
                <div>
                  <div className="text-sm text-gray-500">{t("discount")}</div>
                  <div className="text-gray-900">
                    <span className="mr-2 text-gray-400 line-through">
                      {`NT $${originalAmount}`}
                    </span>
                    {registration.couponCode && (
                      <span className="mr-1 font-mono text-sm text-brand-strong">
                        {registration.couponCode}
                      </span>
                    )}
                    <span className="text-brand-strong">{`−NT $${discountAmount}`}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Payment Section or Entry Voucher Button */}
        {paymentStatus === "confirmed" ? (
          <div className="px-4 py-6 bg-white border-t border-gray-200">
            <Button
              asChild
              className="w-full bg-brand text-ink hover:bg-brand-hover h-12 text-base font-medium"
            >
              <Link href={`/entry-voucher/${registrationKey}`}>
                {t("openEntryPass")}
              </Link>
            </Button>
          </div>
        ) : (
          <div className="">
            {paymentStatus === "reported" && (
              <div className="px-4 py-6 bg-white border-t border-gray-200">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-500">
                      <DollarSign className="w-5 h-5" />
                      <span>{t("amountDue")}</span>
                    </div>
                    <span className="text-xl font-bold text-slate-900">
                      {`NT ${registration.totalAmount}`}
                    </span>
                  </div>
                  <div className="text-center py-3 px-4 bg-slate-50 rounded-xl text-sm text-slate-500 border border-slate-100">
                    {t("reportedNotice")}
                  </div>
                </div>
              </div>
            )}

            {(paymentStatus === "pending" || paymentStatus === "rejected") && (
              <div className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-lg border-t border-slate-100 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] z-50 pb-safe">
                <div className="max-w-md mx-auto px-6 py-4">
                  <div className="flex items-center justify-between gap-4">
                    {/* 左側：金額資訊 */}
                    <div className="flex flex-col">
                      <span className="text-xs text-slate-400 font-medium">{t("totalDue")}</span>
                      <span className="text-xl font-black text-slate-900">
                        <span className="text-sm mr-1 font-bold">NT$</span>
                        <span>{registration.totalAmount}</span>
                      </span>
                    </div>

                    {/* 右側：動作按鈕 */}
                    <Button
                      asChild
                      className="flex-1 bg-brand text-ink hover:bg-brand-hover h-12 rounded-xl text-base font-bold transition-all active:scale-[0.97]"
                    >
                      <Link href={`/report-payment/${registrationKey}`}>
                        {paymentStatus === "rejected" ? t("reportAgain") : t("reportPayment")}
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {event.organizer && (
          <div className="px-4 py-6 bg-white border-t border-gray-200">
            <h3 className="font-semibold text-gray-900 mb-3">{t("organizer")}</h3>
            <div className="flex items-center gap-3">
              {isRenderableImageSrc(event.organizer.photoUrl) && (
                <div className="relative w-12 h-12 rounded-full overflow-hidden bg-gray-100 shrink-0">
                  <Image
                    src={event.organizer.photoUrl}
                    alt={event.organizer.name}
                    fill
                    className="object-cover"
                  />
                </div>
              )}
              <div className="flex-1">
                <div className="font-medium text-gray-900">{event.organizer.name}</div>
                <div className="flex items-center gap-3 mt-1">
                  {event.organizer.instagram && (
                    <a
                      href={event.organizer.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gray-500 hover:text-gray-700"
                    >
                      <SimpleIcon icon={siInstagram} size={20} />
                    </a>
                  )}
                  {event.organizer.facebook && (
                    <a
                      href={event.organizer.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gray-500 hover:text-gray-700"
                    >
                      <SimpleIcon icon={siFacebook} size={20} />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
          <div className="h-24" ></div>
      </div>
    </div>
  );
}
