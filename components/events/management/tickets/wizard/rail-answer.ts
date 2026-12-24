import type { useTranslations } from "next-intl";
import type { PlanStep, TicketPlan } from "@/lib/ticket-plan";

type Translate = ReturnType<typeof useTranslations<"ticketWizard">>;

/** 步驟列每一步下面的小字（已回答的答案） */
export function railAnswer(step: PlanStep, plan: TicketPlan, t: Translate): string {
  const count = (n: number) => t("rail.tickets", { count: n });
  switch (step) {
    case "type": {
      const kind = t(`type.${plan.kind}`);
      return plan.kind === "party" ? kind : t("summary.eventValue", { kind, days: plan.days });
    }
    case "shape":
      return plan.single ? t("rail.oneClass") : t("rail.manyClasses");
    case "price":
    case "tiers":
      return plan.tiered ? t("rail.tiers", { count: plan.tiers.length }) : t("rail.singlePrice");
    case "full":
      return plan.full.enabled ? count(1) : t("summary.notSold");
    case "day":
      return plan.day.enabled ? count(plan.day.tickets.length) : t("summary.notSold");
    case "classes":
      return plan.classes.enabled ? count(plan.classes.tickets.length) : t("summary.notSold");
    case "party":
      if (plan.kind === "party") return count(plan.entry.tickets.length);
      return plan.parties.enabled ? count(plan.parties.tickets.length) : t("summary.notSold");
    case "special": {
      const list = [
        plan.pair.enabled && t("special.pairTitle"),
        plan.early.enabled && t("special.earlyTitle"),
        plan.coupon.enabled && t("special.couponTitle"),
      ].filter(Boolean);
      return list.length ? list.join("、") : t("rail.none");
    }
    default:
      return "";
  }
}
