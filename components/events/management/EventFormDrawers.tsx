"use client";

import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { LocationDrawer } from "./LocationDrawer";
import { OrganizerDrawer } from "./OrganizerDrawer";
import { BankInfoDrawer } from "./BankInfoDrawer";
import { LinePayeeDrawer } from "./LinePayeeDrawer";
import type { UseEventFormReturn } from "@/hooks/use-event-form";

/** 編輯活動資訊時新增常用資料的抽屜（地點／主辦／銀行／LINE 付款好友） */
export function EventFormDrawers({ teamId, form }: { teamId: number; form: UseEventFormReturn }) {
  const t = useTranslations("eventForm.drawers");
  const { drawer, closeDrawer } = form;
  if (drawer === null) return null;

  const title = {
    location: t("addLocation"),
    organizer: t("addOrganizer"),
    bank: t("addBankInfo"),
    linePayee: t("addLinePayee"),
  }[drawer];

  return (
    <Drawer open onClose={closeDrawer} title={title}>
      {drawer === "location" && (
        <LocationDrawer teamId={teamId} onSuccess={form.handleLocationSuccess} onCancel={closeDrawer} />
      )}
      {drawer === "organizer" && (
        <OrganizerDrawer teamId={teamId} onSuccess={form.handleOrganizerSuccess} onCancel={closeDrawer} />
      )}
      {drawer === "bank" && (
        <BankInfoDrawer teamId={teamId} onSuccess={form.handleBankInfoSuccess} onCancel={closeDrawer} />
      )}
      {drawer === "linePayee" && (
        <LinePayeeDrawer teamId={teamId} onSuccess={form.handleLinePayeeSuccess} onCancel={closeDrawer} />
      )}
    </Drawer>
  );
}
