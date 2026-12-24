"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useUploadThing } from "@/lib/uploadthing";
import {
  buildDefaultPlan,
  PLAN_KIND_BY_EVENT_TYPE,
  planProblems,
  spanDays,
  syncPlanDates,
} from "@/components/events/management/tickets/wizard/plan-view";
import {
  DATE_PRESET_BY_TYPE,
  DETAIL_STEPS,
  isDetailStep,
  isTicketStep,
  isValidRange,
  presetRange,
  presetWeekend,
  shiftEnd,
  taipeiToday,
  ticketSteps as ticketStepsOf,
  toPlanStep,
  type CreateStep,
  type DatePreset,
  type DetailStep,
  type PublishItem,
  type TicketStep,
} from "@/lib/create-event";
import { fromTaipeiDateTimeLocal } from "@/lib/format-event-date";
import type { EventType } from "@/lib/event-templates";
import type { TicketPlan } from "@/lib/ticket-plan";
import {
  useSavedBankInfos,
  useSavedLinePayees,
  useSavedLocations,
  useSavedOrganizers,
} from "@/hooks/use-saved-info";

const MAX_COVER_SIZE = 4 * 1024 * 1024;

/**
 * 建立活動精靈的狀態：先填活動細節、再設定票券，最後一次建立活動，存成草稿或直接發布。
 *
 * 必填（類型、名稱、日期）沒填不能往下；地點、收款與選填的步驟可以「之後再填」，
 * 存成草稿後在活動頁的待辦清單補。票券不能跳過，要走完每一題才到得了確認頁。
 */
export function useCreateEvent(teamId: number) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const tForm = useTranslations("eventForm.errors");
  const t = useTranslations("createEvent");
  const tWizard = useTranslations("ticketWizard");
  const tTemplates = useTranslations("eventForm.templates");
  const locale = useLocale();

  const [step, setStep] = useState<CreateStep>("type");
  /** 走到過的步驟：預覽與步驟列依它決定哪些已經「走到」 */
  const [visited, setVisited] = useState<ReadonlySet<CreateStep>>(new Set<CreateStep>(["type"]));
  const [touched, setTouched] = useState(false);

  const [type, setTypeState] = useState<EventType | null>(null);
  const [title, setTitleState] = useState("");
  const [initialRange] = useState(() => presetRange("weekend", presetWeekend(null, taipeiToday())));
  const [startAt, setStartAtState] = useState(initialRange.startAt);
  const [endAt, setEndAtState] = useState(initialRange.endAt);
  const [preset, setPreset] = useState<DatePreset | null>(null);
  /** 自己選過日期就不再跟著活動類型換 */
  const [datesTouched, setDatesTouched] = useState(false);

  const [locationId, setLocationIdState] = useState<number | null>(null);
  const [organizerId, setOrganizerIdState] = useState<number | null>(null);
  const [bankInfoId, setBankInfoIdState] = useState<number | null>(null);
  const [linePay, setLinePayState] = useState(false);
  const [linePayeeId, setLinePayeeIdState] = useState<number | null>(null);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [description, setDescriptionState] = useState("");
  const [planDraft, setPlanDraft] = useState<TicketPlan | null>(null);
  /** 還沒動過票券時，改了日期就整份重新帶入（早鳥截止日也跟著日期） */
  const [planTouched, setPlanTouched] = useState(false);

  const [saving, setSaving] = useState<"draft" | "publish" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** 存草稿時必填還沒填：在那一步顯示提示 */
  const [showRequired, setShowRequired] = useState(false);
  // 中途失敗再按一次時，不要重複建立活動、重複上傳封面、重複寫票券
  const createdEventIdRef = useRef<number | null>(null);
  const uploadedCoverRef = useRef<{ file: File; url: string } | null>(null);
  const savedPlanRef = useRef<string | null>(null);

  const locations = useSavedLocations(teamId);
  const organizers = useSavedOrganizers(teamId);
  const bankInfos = useSavedBankInfos(teamId);
  const linePayees = useSavedLinePayees(teamId);

  const { startUpload } = useUploadThing("eventCover");

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  // 重新整理、關分頁時，瀏覽器先問一次（填到一半的內容只在記憶體裡）。
  // 存好或確認離開後就不擋：router.push 失敗時 Next 會退回整頁跳轉，也會觸發 beforeunload
  const leavingRef = useRef(false);
  useEffect(() => {
    if (!touched) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!leavingRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [touched]);

  const leave = () => {
    if (touched && !window.confirm(t("header.leaveConfirm"))) return;
    leavingRef.current = true;
    router.push("/events");
  };

  const touch = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => {
    setTouched(true);
    fn(...args);
  };

  const applyPreset = (next: DatePreset) => {
    const range = presetRange(next, presetWeekend(startAt.slice(0, 10), taipeiToday()));
    setStartAtState(range.startAt);
    setEndAtState(range.endAt);
    setPreset(next);
  };

  const syncPlan = (plan: TicketPlan) =>
    isValidRange(startAt, endAt)
      ? syncPlanDates(plan, startAt, endAt, locale, (n) => tWizard("labels.dayPass", { n }))
      : plan;
  /** 目前的票券答案；天數一律跟著活動日期 */
  const ticketPlan = planDraft ? syncPlan(planDraft) : null;

  const updateTicketPlan = (fn: (plan: TicketPlan) => TicketPlan) => {
    setPlanTouched(true);
    setPlanDraft((prev) => (prev ? fn(syncPlan(prev)) : prev));
  };

  /** 換類型：日期沒自己改過就換成該類型常見的時間；已設定的票券是照舊類型產生的，要清掉 */
  const setType = (next: EventType) => {
    if (next === type) return;
    if (planTouched && !window.confirm(t("type.switchConfirm"))) return;
    setTypeState(next);
    setPlanDraft(null);
    setPlanTouched(false);
    setVisited((prev) => new Set([...prev].filter(isDetailStep)));
    if (!datesTouched) applyPreset(DATE_PRESET_BY_TYPE[next]);
  };

  const pickPreset = (next: DatePreset) => {
    setDatesTouched(true);
    applyPreset(next);
  };

  const setStartAt = (next: string) => {
    setDatesTouched(true);
    setPreset(null);
    setEndAtState((end) => shiftEnd(startAt, next, end));
    setStartAtState(next);
  };

  const setEndAt = (next: string) => {
    setDatesTouched(true);
    setPreset(null);
    setEndAtState(next);
  };

  const pickCover = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setCoverError(tForm("notAnImage"));
      return;
    }
    if (file.size > MAX_COVER_SIZE) {
      setCoverError(tForm("imageTooLarge"));
      return;
    }
    setCoverError(null);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const removeCover = () => {
    setCoverFile(null);
    setCoverPreview(null);
    setCoverError(null);
  };

  const datesValid = isValidRange(startAt, endAt);
  const filled: Record<DetailStep, boolean> = {
    type: type != null,
    title: title.trim() !== "",
    dates: datesValid,
    location: locationId != null,
    cover: coverFile != null,
    description: description.trim() !== "",
    organizer: organizerId != null,
    // 選了開放 LINE Pay 就要選收款好友，不然存檔時會默默不開
    payment: bankInfoId != null && (!linePay || linePayeeId != null),
  };
  const requiredValid = filled.type && filled.title && filled.dates;

  const ticketSteps = ticketStepsOf(
    ticketPlan ?? { kind: PLAN_KIND_BY_EVENT_TYPE[type ?? "Workshop"], days: spanDays(startAt, endAt) }
  );
  const steps: CreateStep[] = [...DETAIL_STEPS, ...ticketSteps, "review"];
  const idx = steps.indexOf(step);

  const ticketProblems = ticketPlan ? planProblems(ticketPlan) : [];
  /** 每一題都看過、也沒有要修的地方，才算設定好 */
  const ticketsDone =
    ticketPlan != null && ticketProblems.length === 0 && ticketSteps.every((s) => visited.has(s));
  const detailsDone = requiredValid && DETAIL_STEPS.every((s) => visited.has(s));

  const missing: PublishItem[] = [
    ...(filled.location ? [] : ["location" as const]),
    ...(filled.payment ? [] : ["payment" as const]),
    ...(ticketsDone ? [] : ["tickets" as const]),
  ];

  /** 這一題要先修好才能往下；最後一題連「一張票都沒賣」也要擋 */
  const stepProblems =
    !isTicketStep(step)
      ? []
      : step === ticketSteps[ticketSteps.length - 1]
        ? ticketProblems
        : ticketProblems.filter((p) => p.step === toPlanStep(step) && p.key !== "noTickets");

  /** 票券從哪一題開始（或接著）填 */
  const ticketEntry: TicketStep = ticketSteps.find((s) => !visited.has(s)) ?? ticketSteps[0];

  const goTo = (next: CreateStep) => {
    if (!isDetailStep(next) && type != null && (planDraft == null || !planTouched)) {
      setPlanDraft(
        buildDefaultPlan({
          eventType: type,
          startAt,
          endAt,
          locale,
          t: (key, values) => tWizard(key as never, values as never),
          tTemplates: (key) => tTemplates(key as never),
        })
      );
    }
    setStep(next);
    setVisited((prev) => {
      const reached = isDetailStep(next) ? DETAIL_STEPS.slice(0, DETAIL_STEPS.indexOf(next) + 1) : [next];
      return new Set([...prev, ...reached]);
    });
  };

  /**
   * 步驟列能不能直接跳過去：活動細節往回都可以，往後要先把必填的三步填好；
   * 票券要等細節走完，而且一題一題來；確認頁要兩大步都完成。
   */
  const canJumpTo = (target: CreateStep) => {
    if (isDetailStep(target)) return steps.indexOf(target) <= idx || requiredValid;
    if (!detailsDone) return false;
    return isTicketStep(target) ? visited.has(target) || target === ticketEntry : ticketsDone;
  };

  const next = () => {
    if (idx < steps.length - 1) goTo(steps[idx + 1]);
  };
  const back = () => {
    if (idx > 0) goTo(steps[idx - 1]);
  };

  const submit = async (publish: boolean) => {
    if (!requiredValid || type == null) {
      setShowRequired(true);
      setStep(!filled.type ? "type" : !filled.title ? "title" : "dates");
      return;
    }
    if (publish && missing.length > 0) return;
    // 沒設定完的票券不存（裡面有還沒看過的預設價格），先講清楚
    if (!ticketsDone && planTouched && !window.confirm(t("ticketStage.incompleteConfirm"))) return;
    setSaving(publish ? "publish" : "draft");
    setSaveError(null);

    let stage: "save" | "tickets" | "publish" = "save";
    try {
      let coverUrl: string | null = null;
      if (coverFile) {
        if (uploadedCoverRef.current?.file === coverFile) {
          coverUrl = uploadedCoverRef.current.url;
        } else {
          const res = await startUpload([coverFile]);
          const first = res?.[0];
          const url =
            first && ("url" in first ? first.url : (first as { ufsUrl?: string }).ufsUrl);
          if (!url) throw new Error(tForm("coverUploadFailed"));
          uploadedCoverRef.current = { file: coverFile, url };
          coverUrl = url;
        }
      }

      const fields = {
        type,
        title: title.trim(),
        description: description.trim() || null,
        coverUrl,
        startAt: fromTaipeiDateTimeLocal(startAt),
        endAt: fromTaipeiDateTimeLocal(endAt),
        locationId,
        organizerId,
        bankInfoId,
        linePayeeId: linePay ? linePayeeId : null,
      };

      let eventId = createdEventIdRef.current;
      if (eventId == null) {
        const res = await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            teamId,
            ...fields,
            allowMultiplePurchase: false,
            autoCalcAmount: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.event?.id == null) throw new Error(data.error || t("errors.saveFailed"));
        eventId = data.event.id as number;
        createdEventIdRef.current = eventId;
      } else {
        const res = await fetch(`/api/events/${eventId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(fields),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || t("errors.saveFailed"));
      }

      const planJson = ticketsDone ? JSON.stringify(ticketPlan) : null;
      if (planJson && savedPlanRef.current !== planJson) {
        stage = "tickets";
        const res = await fetch(`/api/events/${eventId}/ticket-plan`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: `{"plan":${planJson}}`,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || t("errors.ticketsFailed"));
        savedPlanRef.current = planJson;
      }

      if (publish) {
        stage = "publish";
        const res = await fetch(`/api/events/${eventId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ status: "published" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || t("errors.publishFailed"));
      }

      queryClient.invalidateQueries({ queryKey: ["events"] });
      leavingRef.current = true;
      router.push(`/events/${eventId}`);
    } catch (e) {
      const fallback =
        stage === "tickets" ? t("errors.ticketsFailed") : stage === "publish" ? t("errors.publishFailed") : t("errors.saveFailed");
      setSaveError(e instanceof Error && e.message ? e.message : fallback);
      setSaving(null);
    }
  };

  return {
    teamId,
    // 步驟
    step,
    idx,
    steps,
    ticketSteps,
    ticketEntry,
    visited,
    detailsDone,
    ticketsDone,
    stepProblems,
    goTo,
    canJumpTo,
    next,
    back,
    filled,
    requiredValid,
    missing,
    touched,
    leave,
    showRequired,
    // 答案
    type,
    setType: touch(setType),
    title,
    setTitle: touch(setTitleState),
    startAt,
    endAt,
    preset,
    datesValid,
    pickPreset: touch(pickPreset),
    setStartAt: touch(setStartAt),
    setEndAt: touch(setEndAt),
    locationId,
    setLocationId: touch(setLocationIdState),
    organizerId,
    setOrganizerId: touch(setOrganizerIdState),
    bankInfoId,
    setBankInfoId: touch(setBankInfoIdState),
    linePay,
    setLinePay: touch(setLinePayState),
    linePayeeId,
    setLinePayeeId: touch(setLinePayeeIdState),
    coverPreview,
    coverError,
    pickCover: touch(pickCover),
    removeCover,
    description,
    setDescription: touch(setDescriptionState),
    ticketPlan,
    updateTicketPlan: touch(updateTicketPlan),
    // 常用資訊
    locations,
    organizers,
    bankInfos,
    linePayees,
    // 送出
    saving,
    saveError,
    submit,
  };
}

export type UseCreateEventReturn = ReturnType<typeof useCreateEvent>;
