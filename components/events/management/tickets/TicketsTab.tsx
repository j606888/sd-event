"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { EventData } from "@/hooks/use-event-detail";
import type { Location } from "@/hooks/use-event-form";
import type { TicketDraftsForm } from "@/hooks/use-ticket-drafts";
import { taipeiDateTimeLocal } from "@/lib/format-event-date";
import type { TicketPlan } from "@/lib/ticket-plan";
import { EditScreen } from "../EditScreen";
import { TicketsEditor } from "./TicketsEditor";
import { TicketsView } from "./TicketsView";
import { TicketPlanWizard } from "./wizard/TicketPlanWizard";
import { buildDefaultPlan } from "./wizard/plan-view";

type TicketsTabProps = {
  event: EventData;
  tickets: TicketDraftsForm;
  locations: Location[];
  readOnly: boolean;
  editing: boolean;
  setEditing: (editing: boolean) => void;
};

/** 票券分頁：先看現在賣什麼；「編輯票券」才進編輯畫面，問答則是從頭重建 */
export function TicketsTab({ event, tickets, locations, readOnly, editing, setEditing }: TicketsTabProps) {
  const t = useTranslations("tickets");
  const tForm = useTranslations("eventForm.editScreen");
  const tWizard = useTranslations("ticketWizard");
  const tTemplates = useTranslations("eventForm.templates");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [wizardPlan, setWizardPlan] = useState<TicketPlan | null>(null);

  const startAt = taipeiDateTimeLocal(event.startAt);
  const openWizard = () =>
    setWizardPlan(
      tickets.ticketPlan ??
        buildDefaultPlan({
          eventType: event.type,
          startAt,
          endAt: taipeiDateTimeLocal(event.endAt),
          locale,
          t: (key, values) => tWizard(key as never, values as never),
          tTemplates: (key) => tTemplates(key as never),
        })
    );

  if (tickets.status === "loading") {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }
  // 讀不到完整的票券就不給編輯：少讀到的部分存回去會變成刪除
  if (tickets.status === "error" && !editing) {
    return (
      <div role="alert" className="surface-card flex flex-col items-start gap-3 px-5 py-6">
        <p className="text-[15px] text-ink">{t("view.loadFailed")}</p>
        <Button type="button" variant="outline" className="h-11 bg-white" onClick={() => void tickets.reload()}>
          {tCommon("retry")}
        </Button>
      </div>
    );
  }

  const cancel = () => {
    tickets.reset();
    setEditing(false);
  };
  const save = async () => {
    if (!tickets.dirty || (await tickets.save())) setEditing(false);
  };

  return (
    <>
      <TicketsView
        tickets={tickets.saved}
        locations={locations}
        allowMultiple={event.allowMultiplePurchase}
        readOnly={readOnly}
        onEdit={() => setEditing(true)}
        onWizard={openWizard}
      />
      {editing && (
        <EditScreen
          title={tForm("ticketsTitle")}
          eventTitle={event.title}
          dirty={tickets.dirty}
          saving={tickets.saving}
          error={tickets.saveError}
          onCancel={cancel}
          onSave={save}
        >
          <TicketsEditor
            tickets={tickets}
            locations={locations}
            eventLocationId={event.locationId}
            allowMultiple={event.allowMultiplePurchase}
            onWizard={() => {
              if (tickets.dirty && !window.confirm(tForm("discardConfirm"))) return;
              tickets.reset();
              openWizard();
            }}
          />
        </EditScreen>
      )}
      {wizardPlan && (
        <TicketPlanWizard
          initialPlan={wizardPlan}
          startStep="type"
          eventStartDate={startAt.slice(0, 10)}
          mode="edit"
          onClose={() => setWizardPlan(null)}
          onFinish={async (plan) => {
            const error = await tickets.applyTicketPlan(plan);
            if (!error) {
              setWizardPlan(null);
              setEditing(false);
            }
            return error;
          }}
        />
      )}
    </>
  );
}
