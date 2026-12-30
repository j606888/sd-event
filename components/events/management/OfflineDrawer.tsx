"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useEvent } from "@/hooks/use-event-detail";
import { usePublicEvent } from "@/hooks/use-public-event";
import { useCreateOffline } from "@/hooks/use-registrations";
import { priceGroupSelection } from "@/lib/combo-pricing";
import { defaultOfflineTicketId, offlineTicketOptions } from "@/lib/offline-ticket";
import { entryLabel } from "@/lib/registration-number";
import { computeItemsTotal } from "@/lib/seat-count";
import { ChoiceChips } from "./ChoiceChips";
import { FormField, SaveFooter } from "./FormField";
import { ReceiverSelect } from "./ReceiverSelect";

type Role = "Leader" | "Follower" | "Not sure";

type OfflineDrawerProps = {
  eventId: string;
  onClose: () => void;
  onSaved: (label: string) => void;
};

/**
 * 線下報名：認識的人直接跟主辦或老師報名，只有名字必填。
 * 打開才掛載，欄位不會留到下一次。
 */
export function OfflineDrawer({ eventId, onClose, onSaved }: OfflineDrawerProps) {
  const t = useTranslations("registration.offline");
  const tRole = useTranslations("enums.role");
  const eventQuery = useEvent(eventId);
  const { data: event } = usePublicEvent(eventQuery.data?.publicKey);
  const create = useCreateOffline(eventId);
  const nameRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [pickedTicketId, setPickedTicketId] = useState<number | null>(null);
  /** null = 還沒改過，跟著票價走 */
  const [amountInput, setAmountInput] = useState<string | null>(null);
  const [paid, setPaid] = useState<"yes" | "no">("yes");
  const [role, setRole] = useState<Role>("Not sure");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const tickets = event ? offlineTicketOptions(event) : [];
  const ticketId = pickedTicketId ?? (event ? defaultOfflineTicketId(event) : null);
  const ticketPrice =
    event && ticketId != null
      ? computeItemsTotal(priceGroupSelection(event.groups, [ticketId], event.purchaseItems).lines, 1)
      : 0;
  const amountText = amountInput ?? (event ? String(ticketPrice) : "");
  const amount = amountText === "" ? 0 : Number(amountText);

  const submit = async (next: boolean) => {
    setError(null);
    if (!name.trim()) {
      setError(t("nameRequired"));
      nameRef.current?.focus();
      return;
    }
    try {
      const { registration } = await create.mutateAsync({
        name: name.trim(),
        receivedBy,
        purchaseItemId: ticketId,
        totalAmount: amount,
        paid: paid === "yes",
        role,
      });
      const label = t("added", {
        number: entryLabel({ kind: "registration", number: registration.number }),
        name: registration.contactName,
      });
      onSaved(label);
      if (!next) return onClose();
      // 報給誰、金額、收錢了沒通常一整批都一樣，留著
      setAdded(label);
      setName("");
      setRole("Not sure");
      nameRef.current?.focus();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("failed"));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={t("title")}
      showClose
      footer={
        <SaveFooter
          error={error}
          added={added}
          // 票價還沒載入就存會變成 0 元
          pending={create.isPending || !event}
          onSave={() => void submit(false)}
          onSaveAndNext={() => void submit(true)}
        />
      }
    >
      <div className="flex flex-col gap-5">
        <FormField label={t("name")}>
          <Input
            ref={nameRef}
            value={name}
            placeholder={t("namePlaceholder")}
            autoComplete="off"
            className="h-12 text-[17px] font-medium md:text-[17px]"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField as="div" label={t("receivedBy")} optional>
          <ReceiverSelect eventId={eventId} enabled value={receivedBy} onChange={setReceivedBy} />
        </FormField>
        {tickets.length > 1 && (
          <FormField as="div" label={t("ticket")}>
            <ChoiceChips
              label={t("ticket")}
              stacked
              options={tickets.map((item) => ({ value: item.id, label: item.name }))}
              value={ticketId}
              onChange={setPickedTicketId}
            />
          </FormField>
        )}
        <FormField label={t("amount")}>
          <Input
            inputMode="numeric"
            value={amountText}
            placeholder="0"
            autoComplete="off"
            className="h-12 text-[17px] font-medium tabular-nums md:text-[17px]"
            onChange={(e) => setAmountInput(e.target.value.replace(/\D/g, "").slice(0, 7))}
          />
        </FormField>
        {/* 0 元不用收，伺服器直接算已收款 */}
        {amount > 0 && (
          <FormField as="div" label={t("paidQuestion")}>
            <ChoiceChips
              label={t("paidQuestion")}
              options={[
                { value: "yes", label: t("paidYes") },
                { value: "no", label: t("paidNo") },
              ]}
              value={paid}
              onChange={(v) => setPaid(v as "yes" | "no")}
            />
          </FormField>
        )}
        <FormField as="div" label={t("role")} optional>
          <ChoiceChips
            label={t("role")}
            options={[
              { value: "Leader", label: tRole("Leader") },
              { value: "Follower", label: tRole("Follower") },
              { value: "Not sure", label: tRole("notSure") },
            ]}
            value={role}
            onChange={(v) => setRole(v as Role)}
          />
        </FormField>
      </div>
    </Drawer>
  );
}
