"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { WizardHelp } from "@/components/events/management/tickets/wizard/WizardHelp";
import { DETAIL_STEPS, STEP_KIND, isDetailStep, isTicketStep, stageOf, type CreateStep } from "@/lib/create-event";
import { cn } from "@/lib/utils";
import { useCreateEvent } from "@/hooks/use-create-event";
import { CreateEventPreview } from "./CreateEventPreview";
import { CreateEventRail, shapePending, useStepLabel } from "./CreateEventRail";
import {
  CoverStep,
  DatesStep,
  DescriptionStep,
  LocationStep,
  OrganizerStep,
  PaymentStep,
  ReviewStep,
  TicketStageStep,
  TitleStep,
  TypeStep,
} from "./CreateEventSteps";

/**
 * 建立活動：第一大步填活動細節，第二大步設定票券，最後確認才建立。
 * 全螢幕蓋住後台版面，專心填完；右邊的報名頁預覽跟著長出來。
 */
export function CreateEventWizard({ teamId }: { teamId: number }) {
  const t = useTranslations("createEvent");
  const form = useCreateEvent(teamId);
  const { step, idx } = form;
  const [previewOpen, setPreviewOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  // 換步驟：捲回頂端、把焦點移到題目（鍵盤與讀屏使用者知道換頁了）
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    scrollRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const label = useStepLabel(form);
  const stage = stageOf(step);
  const kind = isDetailStep(step) ? STEP_KIND[step] : stage === "tickets" ? "required" : null;
  const isLast = step === "review";
  const canContinue = isDetailStep(step)
    ? form.filled[step]
    : form.stepProblems.length === 0 && !(step === "tickets.shape" && shapePending(form));
  const skippable = kind === "publish" || kind === "optional";
  const nextStep = form.steps[idx + 1];
  const nextLabel =
    step === "payment"
      ? t("nav.nextTickets")
      : step === "tickets.shape" && shapePending(form)
        ? t("nav.nextPlain")
        : nextStep
          ? t("nav.next", { step: label(nextStep) })
          : "";
  // 這一大步裡的第幾題；「只有一堂課嗎」還沒回答時，不知道後面有幾題
  const stageSteps: readonly CreateStep[] = stage === "tickets" ? form.ticketSteps : DETAIL_STEPS;
  const n = stageSteps.indexOf(step) + 1;
  const total = stageSteps.length;
  const countless = stage === "review" || (stage === "tickets" && shapePending(form));
  const heading = countless ? t(`stages.${stage}`) : t("stageStep", { stage: t(`stages.${stage}`), n, total });
  const mobileHeading =
    stage === "review"
      ? t("mobile.review")
      : countless
        ? t("mobile.ticketsStart")
        : t(`mobile.${stage}`, { n, total });
  const bars = [
    stage === "details" ? n / total : 1,
    stage === "details" ? 0 : stage === "review" ? 1 : countless ? 0.1 : n / total,
  ];
  const busy = form.saving != null;

  // z-[95]：蓋過側邊欄（z-70）與模擬檢視橫幅（z-90）
  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-paper">
      <header className="flex shrink-0 items-center gap-2 border-b border-hairline bg-white px-2 py-1.5 sm:px-4">
        <button
          type="button"
          onClick={form.leave}
          aria-label={t("header.leave")}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-gray-100 cursor-pointer"
        >
          <X className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-base font-bold text-ink">{t("header.title")}</h1>
        </div>
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          aria-label={t("header.preview")}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink ring-1 ring-inset ring-card-border hover:bg-paper xl:hidden cursor-pointer"
        >
          <Eye className="size-[18px]" />
        </button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => form.submit(false)}
          className="h-11 shrink-0 px-3.5 text-sm font-semibold"
        >
          {form.saving === "draft" ? t("nav.saving") : t("header.saveDraft")}
        </Button>
      </header>
      <div className="shrink-0 border-b border-hairline bg-white px-4 pb-3 lg:hidden">
        <button
          type="button"
          onClick={() => setRailOpen(true)}
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left cursor-pointer"
        >
          <span className="min-w-0 truncate text-[15px] font-bold text-ink">{mobileHeading}</span>
          <span className="shrink-0 text-sm font-semibold text-brand-strong">{t("mobile.showAll")}</span>
        </button>
        <div aria-hidden className="flex gap-1.5">
          {bars.map((value, i) => (
            <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-hairline">
              <div
                className="h-full bg-brand transition-[width] motion-reduce:transition-none"
                style={{ width: `${Math.round(value * 100)}%` }}
              />
            </div>
          ))}
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[1320px] items-start gap-6 px-4 py-5 md:px-6 md:py-7">
          <CreateEventRail form={form} className="sticky top-0 hidden w-60 shrink-0 lg:block" />

          {/* 後台版面已經有 <main>，這裡不再包一層 */}
          <div className="min-w-0 flex-1">
            <section className="surface-card flex flex-col gap-6 px-5 pt-5 md:px-7 md:pt-6 lg:pb-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[13px] font-semibold text-brand-strong">
                  {heading}
                </span>
                {kind && (
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      kind === "required" && "bg-brand-soft text-brand-strong",
                      kind === "publish" && "bg-butter-soft text-butter-ink",
                      kind === "optional" && "bg-field text-gray-700"
                    )}
                  >
                    {t(`kind.${kind}`)}
                  </span>
                )}
                {stage === "tickets" && <WizardHelp key={step} />}
              </div>

              <div ref={headingRef} tabIndex={-1} className="outline-none">
                {step === "type" && <TypeStep form={form} />}
                {step === "title" && <TitleStep form={form} />}
                {step === "dates" && <DatesStep form={form} />}
                {step === "location" && <LocationStep form={form} />}
                {step === "cover" && <CoverStep form={form} />}
                {step === "description" && <DescriptionStep form={form} />}
                {step === "organizer" && <OrganizerStep form={form} />}
                {step === "payment" && <PaymentStep form={form} />}
                {isTicketStep(step) && form.ticketPlan && (
                  <TicketStageStep form={form} plan={form.ticketPlan} step={step} />
                )}
                {step === "review" && <ReviewStep form={form} />}
              </div>

              {form.saveError && (
                <p role="alert" className="text-sm font-medium text-red-600">
                  {form.saveError}
                </p>
              )}

              {/* 手機貼在畫面底部，桌機跟著卡片 */}
              <div className="sticky bottom-0 -mx-5 flex flex-col gap-2 rounded-b-2xl border-t border-hairline bg-white px-5 py-3 md:-mx-7 md:px-7 lg:static lg:mx-0 lg:rounded-none lg:px-0 lg:pb-0 lg:pt-4">
                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={idx === 0}
                    onClick={form.back}
                    aria-label={t("nav.back")}
                    className="h-12 shrink-0 gap-2 px-3 text-[15px] font-semibold"
                  >
                    <ArrowLeft className="size-4" aria-hidden />
                    <span className="hidden sm:inline">{t("nav.back")}</span>
                  </Button>
                  <div className="flex min-w-0 flex-1 justify-end gap-2">
                    {isLast ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busy}
                          onClick={() => form.submit(false)}
                          className="h-12 shrink-0 px-4 text-[15px] font-semibold"
                        >
                          {form.saving === "draft" ? t("nav.saving") : t("nav.saveDraft")}
                        </Button>
                        <Button
                          type="button"
                          disabled={busy || form.missing.length > 0}
                          onClick={() => form.submit(true)}
                          className="h-12 min-w-0 gap-2 bg-butter px-4 text-[15px] font-bold text-ink hover:bg-butter-hover sm:px-5"
                        >
                          {form.saving === "publish" && <Loader2 className="size-4 animate-spin" aria-hidden />}
                          <span className="truncate">{form.saving === "publish" ? t("nav.publishing") : t("nav.publish")}</span>
                        </Button>
                      </>
                    ) : (
                      <>
                        {skippable && !canContinue && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={form.next}
                            className="h-12 shrink-0 px-3.5 text-[15px] font-semibold sm:px-4"
                          >
                            {t("nav.skip")}
                          </Button>
                        )}
                        <Button
                          type="button"
                          disabled={!canContinue}
                          onClick={form.next}
                          className="h-12 min-w-0 flex-1 gap-2 bg-brand px-4 text-[15px] font-bold text-ink hover:bg-brand-hover sm:flex-none sm:px-5"
                        >
                          <span className="truncate">{nextLabel}</span>
                          <ArrowRight className="size-4" aria-hidden />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {isLast && form.missing.length > 0 && (
                  <p className="text-right text-[13px] text-muted-ink">
                    {t("nav.publishHint", { count: form.missing.length })}
                  </p>
                )}
              </div>
            </section>
          </div>

          <aside className="sticky top-0 hidden w-80 shrink-0 flex-col gap-2.5 xl:flex">
            <div>
              <h2 className="text-[15px] font-bold text-ink">{t("preview.title")}</h2>
              <p className="text-[13px] text-muted-ink">{t("preview.subtitle")}</p>
            </div>
            <CreateEventPreview form={form} />
          </aside>
        </div>
      </div>

      {railOpen && (
        <Drawer open onClose={() => setRailOpen(false)} title={t("rail.drawerTitle")} className="bg-paper">
          <CreateEventRail form={form} onNavigate={() => setRailOpen(false)} />
        </Drawer>
      )}

      {previewOpen && (
        <Drawer open onClose={() => setPreviewOpen(false)} title={t("preview.title")}>
          <CreateEventPreview form={form} />
        </Drawer>
      )}
    </div>
  );
}
