"use client";

import { useState } from "react";
import { Check, ChevronLeft, Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useGuestCheckIn, useRemoveGuest } from "@/hooks/use-guests";
import { useReadOnly } from "@/hooks/use-session";
import { formatClockTime } from "@/lib/format-event-date";
import { entryLabel, entryPath, type EntryRef } from "@/lib/registration-number";
import type { EventGuest } from "@/types/guest";
import { ConfirmActionDrawer } from "./ConfirmActionDrawer";
import { CopyLinkButton } from "./CopyLinkButton";
import { SourceTag } from "./SourceTag";

type GuestDetailProps = {
  eventId: string;
  guest: EventGuest;
  /** 管理員才能編輯與移除；驗票人員只能入場 */
  canManage: boolean;
  layout: "page" | "panel";
  onBack: () => void;
  onEdit: () => void;
  onRemoved: () => void;
};

export function GuestDetail({
  eventId,
  guest,
  canManage,
  layout,
  onBack,
  onEdit,
  onRemoved,
}: GuestDetailProps) {
  const t = useTranslations("events.guests");
  const tDetail = useTranslations("registration.detail");
  const tCommon = useTranslations("common");
  const readOnly = useReadOnly();
  const checkIn = useGuestCheckIn(eventId);
  const remove = useRemoveGuest(eventId);
  const [removeOpen, setRemoveOpen] = useState(false);
  const entryRef: EntryRef = { kind: "guest", number: guest.number };

  const rows = [
    { label: t("studio"), value: guest.studio || t("notFilled") },
    { label: t("who"), value: guest.note || t("notFilled") },
    { label: t("fee"), value: t("noPayment") },
    {
      label: t("entry"),
      value: guest.checkedInAt
        ? t("enteredAt", { time: formatClockTime(guest.checkedInAt) })
        : t("notEntered"),
    },
  ];

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-between">
        {layout === "page" ? (
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-10 cursor-pointer items-center gap-1.5 pr-3 text-sm text-gray-600 hover:text-ink"
          >
            <ChevronLeft className="size-4" />
            <span>{tDetail("backToList")}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onBack}
            aria-label={tDetail("closeDetail")}
            className="flex size-9 cursor-pointer items-center justify-center rounded-lg bg-field text-muted-ink hover:text-ink"
          >
            <X className="size-4" />
          </button>
        )}
        <CopyLinkButton path={entryPath(eventId, entryRef)} />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className="font-display text-xl font-bold text-muted-ink tabular-nums">{entryLabel(entryRef)}</span>
        <h2 className="min-w-0 font-display text-xl font-bold break-words text-ink">{guest.name}</h2>
        <SourceTag source="guest" />
      </div>

      <dl className="divide-y divide-hairline border-y border-hairline">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 py-3 text-[15px]">
            <dt className="shrink-0 text-muted-ink">{row.label}</dt>
            <dd className="min-w-0 text-right font-semibold break-words text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>

      {checkIn.error && (
        <p role="alert" className="text-sm text-red-600">
          {checkIn.error.message}
        </p>
      )}

      {!readOnly && (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant={guest.checkedIn ? "outline" : "default"}
            disabled={checkIn.isPending}
            onClick={() => checkIn.mutate({ guestId: guest.id, checkedIn: !guest.checkedIn })}
            className={
              guest.checkedIn
                ? "h-12 rounded-xl text-[15px]"
                : "h-12 gap-1.5 rounded-xl bg-brand text-base font-bold text-ink hover:bg-brand-hover"
            }
          >
            {!guest.checkedIn && <Check className="size-5" />}
            <span>
              {checkIn.isPending ? tCommon("processing") : guest.checkedIn ? t("undoCheckIn") : t("checkIn")}
            </span>
          </Button>
          {canManage && (
            <>
              <Button type="button" variant="outline" onClick={onEdit} className="h-12 gap-1.5 rounded-xl text-[15px]">
                <Pencil className="size-4" />
                <span>{tCommon("edit")}</span>
              </Button>
              <button
                type="button"
                onClick={() => setRemoveOpen(true)}
                className="h-11 cursor-pointer text-sm font-semibold text-red-700 hover:underline"
              >
                {t("remove")}
              </button>
            </>
          )}
        </div>
      )}

      <ConfirmActionDrawer
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={t("removeTitle", { name: guest.name })}
        description={t("removeDescription")}
        confirmLabel={t("remove")}
        pendingLabel={tCommon("processing")}
        destructive
        onConfirm={async () => {
          await remove.mutateAsync(guest.id);
          onRemoved();
        }}
      />
    </div>
  );
}
