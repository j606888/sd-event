"use client";

import { ImageUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SegmentedToggle } from "@/components/ui/segmented";
import { DescriptionEditor } from "./DescriptionEditor";
import { LocationSelect } from "./LocationSelect";
import { OrganizerSelect } from "./OrganizerSelect";
import { BankInfoSelect } from "./BankInfoSelect";
import { LinePayeeSelect } from "./LinePayeeSelect";
import { EVENT_TYPES, isEventType } from "@/lib/event-templates";
import type { UseEventFormReturn } from "@/hooks/use-event-form";
import { useMediaQuery } from "@/hooks/use-media-query";

const CARD = "surface-card flex flex-col gap-4 p-4 sm:p-5";

function CardHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display text-base font-bold text-ink">{children}</h2>;
}

/**
 * 編輯活動資訊的欄位（外框與儲存在 EditScreen）。
 *
 * 桌機雙欄：左邊是要「寫」的，右邊是要「選」的。手機單欄，時間地點與封面排在長描述前面，
 * 不然要滑很久才看得到；描述編輯器同時只掛載一份，上傳狀態才不會分裂。
 */
export function EventInfoEditor({ form }: { form: UseEventFormReturn }) {
  const t = useTranslations("eventForm");
  const tCommon = useTranslations("common");
  const isWide = useMediaQuery("(min-width: 1024px)");
  const coverSrc = form.previewUrl || form.coverUrl || "";

  const cover = (
    <section className={CARD} aria-label={t("cover.heading")}>
      <CardHeading>{t("cover.heading")}</CardHeading>
      {coverSrc ? (
        <div className="grid grid-cols-[minmax(0,11fr)_minmax(0,9fr)] items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- 要照原圖比例完整顯示，也要支援剛選的 blob: 預覽 */}
          <img
            src={coverSrc}
            alt={t("cover.heading")}
            className="h-auto max-h-80 w-full rounded-xl border border-card-border bg-field object-contain"
          />
          <div className="flex flex-col gap-2">
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-2 text-sm font-semibold text-ink transition-colors focus-within:ring-2 focus-within:ring-brand hover:border-ink">
              <input type="file" accept="image/*" onChange={form.handleFileSelect} className="sr-only" />
              <ImageUp className="size-4 shrink-0" aria-hidden />
              <span>{t("cover.change")}</span>
            </label>
            <button
              type="button"
              onClick={form.removeCover}
              className="h-11 cursor-pointer rounded-xl text-sm font-semibold text-red-700 transition-colors hover:bg-red-50"
            >
              {tCommon("remove")}
            </button>
            <p className="text-[13px] leading-relaxed text-muted-ink">{t("cover.uncropped")}</p>
          </div>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-gray-400 px-4 py-6 text-muted-ink transition-colors focus-within:ring-2 focus-within:ring-brand hover:border-brand-strong hover:text-ink">
          <input type="file" accept="image/*" onChange={form.handleFileSelect} className="sr-only" />
          <ImageUp className="size-6 shrink-0" aria-hidden />
          <span className="flex flex-col">
            <span className="text-sm font-semibold">{t("cover.choose")}</span>
            <span className="text-[13px]">{t("cover.hint")}</span>
          </span>
        </label>
      )}
    </section>
  );

  const timeAndPlace = (
    <section className={CARD} aria-label={t("basic.timeAndPlace")}>
      <CardHeading>{t("basic.timeAndPlace")}</CardHeading>
      <div className="flex flex-col gap-2">
        <Label htmlFor="startTime">{t("basic.start")}</Label>
        <Input
          id="startTime"
          type="datetime-local"
          value={form.startAt}
          onChange={(e) => form.handleStartAtChange(e.target.value)}
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="endTime">{t("basic.end")}</Label>
        <Input
          id="endTime"
          type="datetime-local"
          value={form.endAt}
          onChange={(e) => form.setEndAt(e.target.value)}
          className="h-11"
        />
      </div>
      <LocationSelect
        value={form.locationId}
        locations={form.locations}
        onValueChange={form.setLocationId}
        onAddClick={form.openDrawer("location")}
      />
    </section>
  );

  return (
    <div className="mx-auto grid max-w-[1100px] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
      <section className={CARD} aria-label={t("basic.contentLabel")}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="title">{t("basic.titleLabel")}</Label>
          <Input
            id="title"
            placeholder={t("basic.titlePlaceholder")}
            value={form.title}
            onChange={(e) => form.setTitle(e.target.value)}
            className="h-11 text-base font-semibold md:text-base"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label>{t("basic.typeLabel")}</Label>
          <SegmentedToggle
            size="md"
            aria-label={t("basic.typeLabel")}
            value={form.type}
            onChange={(v) => {
              if (isEventType(v) && v !== form.type) form.setType(v);
            }}
            options={EVENT_TYPES.map((option) => ({ value: option.value, label: option.label }))}
            className="h-11 self-start p-1"
          />
        </div>
        {isWide && (
          <div className="flex min-h-[36rem] flex-col">
            <DescriptionEditor value={form.description} onChange={form.setDescription} tall />
          </div>
        )}
      </section>

      <div className="flex flex-col gap-4">
        {isWide ? cover : timeAndPlace}
        {isWide ? timeAndPlace : cover}
        {!isWide && (
          <section className={CARD} aria-label={t("description.label")}>
            <DescriptionEditor value={form.description} onChange={form.setDescription} />
          </section>
        )}
        <section className={CARD} aria-label={t("basic.organizerAndPayment")}>
          <CardHeading>{t("basic.organizerAndPayment")}</CardHeading>
          <OrganizerSelect
            value={form.organizerId}
            organizers={form.organizers}
            onValueChange={form.setOrganizerId}
            onAddClick={form.openDrawer("organizer")}
          />
          <BankInfoSelect
            value={form.bankInfoId}
            bankInfos={form.bankInfos}
            onValueChange={form.setBankInfoId}
            onAddClick={form.openDrawer("bank")}
          />
          <LinePayeeSelect
            value={form.linePayeeId}
            linePayees={form.linePayees}
            onValueChange={form.setLinePayeeId}
            onAddClick={form.openDrawer("linePayee")}
          />
        </section>
      </div>
    </div>
  );
}
