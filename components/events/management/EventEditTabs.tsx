"use client";

import { useCallback, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { EditScreen } from "./EditScreen";
import { EventFormDrawers } from "./EventFormDrawers";
import { EventInfoEditor } from "./EventInfoEditor";
import { EventInfoView } from "./EventInfoView";
import { TicketsTab } from "./tickets/TicketsTab";
import type { EventData } from "@/hooks/use-event-detail";
import { useEventForm } from "@/hooks/use-event-form";
import { useReadOnly } from "@/hooks/use-session";
import { useTicketDrafts } from "@/hooks/use-ticket-drafts";
import type { EventTabId } from "@/hooks/use-tab-param";

export type EditingTab = "basic" | "tickets" | null;

type EventEditTabsProps = {
  event: EventData;
  activeTab: EventTabId;
  setTab: (tab: EventTabId) => void;
  /** 正在編輯哪一頁；null = 都在看 */
  editing: EditingTab;
  setEditing: (editing: EditingTab) => void;
};

/**
 * 「票券」與「活動資訊」兩頁：平常都是看的，按「編輯」才換成蓋滿畫面的編輯畫面，
 * 按「儲存」才生效，儲存或取消後才離開。
 */
export function EventEditTabs({ event, activeTab, setTab, editing, setEditing }: EventEditTabsProps) {
  const t = useTranslations("eventForm.editScreen");
  const readOnly = useReadOnly();
  const queryClient = useQueryClient();
  const form = useEventForm({ teamId: event.teamId, eventId: event.id, initialData: event });
  const tickets = useTicketDrafts(event.id);

  // 活動資料更新、打開或離開編輯畫面時，欄位都回到上次存好的內容；正在編輯時不動
  const { reset } = form;
  const editingInfo = editing === "basic";
  const editingInfoRef = useRef(editingInfo);
  useEffect(() => {
    const wasEditing = editingInfoRef.current;
    editingInfoRef.current = editingInfo;
    if (!wasEditing || !editingInfo) reset();
  }, [editingInfo, reset]);

  // 已賣出張數會一直變，切到票券頁就重新讀一次（編輯中不重讀，免得蓋掉修改）
  const { reload } = tickets;
  const viewingTickets = activeTab === "tickets" && editing === null;
  useEffect(() => {
    if (viewingTickets) void reload();
  }, [viewingTickets, reload]);

  const close = useCallback(() => setEditing(null), [setEditing]);

  const saveInfo = async () => {
    if (!form.dirty) {
      close();
      return;
    }
    const saved = await form.save();
    if (!saved) return;
    queryClient.setQueryData(["event", String(event.id)], (prev: EventData | undefined) =>
      prev ? { ...prev, ...saved } : prev
    );
    queryClient.invalidateQueries({ queryKey: ["events"] });
    close();
  };

  return (
    <div className="w-full">
      {activeTab === "basic" && (
        <EventInfoView
          event={event}
          lists={form}
          ticketNames={
            tickets.status === "ready"
              ? tickets.saved.purchaseItems.filter((i) => !i.hidden).map((i) => i.name)
              : null
          }
          readOnly={readOnly}
          onEdit={() => setEditing("basic")}
          onViewTickets={() => setTab("tickets")}
        />
      )}
      {activeTab === "basic" && editingInfo && (
        <EditScreen
          title={t("infoTitle")}
          eventTitle={event.title}
          dirty={form.dirty}
          saving={form.saving}
          error={form.saveError}
          onCancel={close}
          onSave={saveInfo}
        >
          <EventInfoEditor form={form} />
          <EventFormDrawers teamId={event.teamId} form={form} />
        </EditScreen>
      )}

      {activeTab === "tickets" && (
        <TicketsTab
          event={event}
          tickets={tickets}
          locations={form.locations}
          readOnly={readOnly}
          editing={editing === "tickets"}
          setEditing={(on) => setEditing(on ? "tickets" : null)}
        />
      )}
    </div>
  );
}
