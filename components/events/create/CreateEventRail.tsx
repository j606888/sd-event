"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { railAnswer } from "@/components/events/management/tickets/wizard/rail-answer";
import {
  DETAIL_STEPS,
  STEP_KIND,
  isTicketStep,
  stageOf,
  toPlanStep,
  type CreateStage,
  type CreateStep,
} from "@/lib/create-event";
import { isShapeAnswered } from "@/lib/ticket-plan";
import { cn } from "@/lib/utils";
import type { UseCreateEventReturn } from "@/hooks/use-create-event";
import { planTicketSummary, useStepAnswers } from "./CreateEventSteps";

/** 每一步的名稱；純 Party 的票券叫「入場票」 */
export function useStepLabel(form: UseCreateEventReturn) {
  const t = useTranslations("createEvent.steps");
  const tTicket = useTranslations("ticketWizard.steps");
  return (step: CreateStep) => {
    if (!isTicketStep(step)) return t(step);
    const planStep = toPlanStep(step);
    return planStep === "party" && form.type === "Party" ? tTicket("partyEntry") : tTicket(planStep);
  };
}

/** 票券還停在「只有一堂課嗎」：後面有幾題要看答案才知道 */
export function shapePending(form: UseCreateEventReturn): boolean {
  return form.type === "Workshop" && !(form.ticketPlan && isShapeAnswered(form.ticketPlan));
}

/**
 * 建立步驟：兩大步加確認，一條走到底。正在填的那一大步展開小步驟，其他收成一行。
 * 桌機固定在左邊，手機收在「看全部步驟」裡。
 */
export function CreateEventRail({
  form,
  onNavigate,
  className,
}: {
  form: UseCreateEventReturn;
  onNavigate?: () => void;
  className?: string;
}) {
  const t = useTranslations("createEvent");
  const tWizard = useTranslations("ticketWizard");
  const label = useStepLabel(form);
  const answers = useStepAnswers(form);
  const stage = stageOf(form.step);
  const go = (step: CreateStep) => {
    form.goTo(step);
    onNavigate?.();
  };

  const laterCount = DETAIL_STEPS.filter((s) => STEP_KIND[s] === "publish" && !form.filled[s]).length;
  const progress = (steps: readonly CreateStep[]) =>
    t("rail.stageProgress", { n: steps.indexOf(form.step) + 1, total: steps.length });

  const stages: { id: CreateStage; steps: readonly CreateStep[]; target: CreateStep; done: boolean; sub: string }[] = [
    {
      id: "details",
      steps: DETAIL_STEPS,
      target: "type",
      done: form.detailsDone,
      sub:
        stage === "details"
          ? progress(DETAIL_STEPS)
          : laterCount > 0
            ? t("rail.stageLater", { count: laterCount })
            : t("rail.stageDone"),
    },
    {
      id: "tickets",
      steps: form.ticketSteps,
      target: form.ticketsDone ? form.ticketSteps[0] : form.ticketEntry,
      done: form.ticketsDone,
      sub:
        stage === "tickets"
          ? shapePending(form)
            ? t("rail.ticketsFirst")
            : progress(form.ticketSteps)
          : form.ticketsDone && form.ticketPlan
            ? tWizard("rail.tickets", { count: planTicketSummary(form.ticketPlan).count })
            : form.ticketSteps.some((s) => form.visited.has(s))
              ? t("rail.ticketsPartial")
              : t("rail.ticketsTodo"),
    },
    {
      id: "review",
      steps: [],
      target: "review",
      done: false,
      sub: stage === "review" ? t("rail.reviewNow") : t("rail.reviewTodo"),
    },
  ];

  const subStep = (s: CreateStep) => {
    const current = s === form.step;
    const seen = form.visited.has(s);
    const ticket = isTicketStep(s);
    const filled = ticket ? seen : s !== "review" && form.filled[s];
    const later = !ticket && s !== "review" && !current && seen && !filled && STEP_KIND[s] !== "required";
    const done = !current && seen && filled;
    const answer = ticket
      ? form.ticketPlan
        ? railAnswer(toPlanStep(s), form.ticketPlan, tWizard)
        : ""
      : s !== "review"
        ? answers[s]
        : "";
    const sub = current
      ? ticket || !filled
        ? t("rail.filling")
        : answer
      : later
        ? t("rail.later")
        : done
          ? answer
          : t("rail.notYet");
    return (
      <li key={s}>
        <button
          type="button"
          onClick={() => go(s)}
          disabled={!form.canJumpTo(s)}
          aria-current={current ? "step" : undefined}
          className={cn(
            "flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2.5 py-1.5 text-left cursor-pointer disabled:cursor-default",
            current ? "bg-white ring-1 ring-inset ring-card-border" : "enabled:hover:bg-white/60"
          )}
        >
          <span
            aria-hidden
            className={cn(
              "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full",
              current
                ? "bg-ink"
                : done
                  ? "bg-brand text-ink"
                  : later
                    ? "border-2 border-dashed border-butter-ink"
                    : "border-2 border-gray-300"
            )}
          >
            {done && <Check className="size-2.5" strokeWidth={4} />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold text-ink">{label(s)}</span>
            <span className={cn("truncate text-xs", later ? "font-semibold text-butter-ink" : "text-muted-ink")}>
              {sub}
            </span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <nav aria-label={t("rail.label")} className={className}>
      <ol className="flex flex-col gap-1">
        {stages.map((s, i) => {
          const current = s.id === stage;
          const done = s.done && !current;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => go(s.target)}
                disabled={!form.canJumpTo(s.target)}
                aria-current={current && s.id === "review" ? "step" : undefined}
                className="flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left enabled:hover:bg-white/60 cursor-pointer disabled:cursor-default"
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                    current ? "bg-ink text-white" : done ? "bg-brand text-ink" : "bg-hairline text-muted-ink"
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : <span>{i + 1}</span>}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-bold leading-snug text-ink">{t(`stages.${s.id}`)}</span>
                  <span className="text-xs text-muted-ink">{s.sub}</span>
                </span>
              </button>
              {current && s.steps.length > 0 && (
                <ol className="mb-2 ml-6 flex flex-col gap-0.5 border-l-2 border-hairline pl-2.5 pt-1">
                  {s.steps.map(subStep)}
                  {s.id === "tickets" && shapePending(form) && (
                    <li className="px-2.5 py-1.5 text-xs text-muted-ink">{t("rail.moreSteps")}</li>
                  )}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
