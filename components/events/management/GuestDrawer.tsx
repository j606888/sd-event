"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useSaveGuest } from "@/hooks/use-guests";
import { entryLabel } from "@/lib/registration-number";
import type { EventGuest } from "@/types/guest";
import { FormField, SaveFooter } from "./FormField";

type GuestDrawerProps = {
  eventId: string;
  /** 有給就是編輯這一位 */
  guest?: EventGuest;
  onClose: () => void;
  onSaved: (label: string) => void;
};

/** 加入／編輯邀請名單。打開才掛載，欄位不會留到下一次。 */
export function GuestDrawer({ eventId, guest, onClose, onSaved }: GuestDrawerProps) {
  const t = useTranslations("events.guests");
  const tOffline = useTranslations("registration.offline");
  const save = useSaveGuest(eventId);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(guest?.name ?? "");
  const [studio, setStudio] = useState(guest?.studio ?? "");
  const [note, setNote] = useState(guest?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const submit = async (next: boolean) => {
    setError(null);
    if (!name.trim()) {
      setError(tOffline("nameRequired"));
      nameRef.current?.focus();
      return;
    }
    try {
      const { guest: saved } = await save.mutateAsync({ guestId: guest?.id, body: { name, studio, note } });
      const label = tOffline("added", {
        number: entryLabel({ kind: "guest", number: saved.number }),
        name: saved.name,
      });
      onSaved(label);
      if (!next) return onClose();
      setAdded(label);
      setName("");
      // 教室留著：常常一次加同一間教室的好幾位
      setNote("");
      nameRef.current?.focus();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("saveFailed"));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={guest ? t("editTitle") : t("addTitle")}
      showClose
      footer={
        <SaveFooter
          error={error}
          added={added}
          pending={save.isPending}
          onSave={() => void submit(false)}
          onSaveAndNext={guest ? undefined : () => void submit(true)}
        />
      }
    >
      <div className="flex flex-col gap-5">
        <FormField label={tOffline("name")}>
          <Input
            ref={nameRef}
            value={name}
            placeholder={t("namePlaceholder")}
            autoComplete="off"
            className="h-12 text-[17px] font-medium md:text-[17px]"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label={t("studio")} optional>
          <Input
            value={studio}
            placeholder={t("studioPlaceholder")}
            autoComplete="off"
            className="h-12 text-[17px] font-medium md:text-[17px]"
            onChange={(e) => setStudio(e.target.value)}
          />
        </FormField>
        <FormField label={t("who")} optional>
          <Input
            value={note}
            placeholder={t("whoPlaceholder")}
            autoComplete="off"
            className="h-12 text-[17px] font-medium md:text-[17px]"
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  );
}
