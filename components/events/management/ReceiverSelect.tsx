"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { useReceivers } from "@/hooks/use-registrations";
import { cn } from "@/lib/utils";

type ReceiverSelectProps = {
  eventId: string;
  enabled: boolean;
  value: string;
  onChange: (name: string) => void;
};

/**
 * 報給誰：選以前填過的名字，或新增一個。
 * 選項就是團隊過去線下報名填過的名字，存檔後下次自動出現，不用另外管理。
 */
export function ReceiverSelect({ eventId, enabled, value, onChange }: ReceiverSelectProps) {
  const t = useTranslations("registration.offline");
  const { data } = useReceivers(eventId, enabled);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const names = value && !data?.includes(value) ? [value, ...(data ?? [])] : (data ?? []);

  const pick = (name: string) => {
    onChange(name);
    setDraft("");
    setOpen(false);
  };

  const row = (key: string, label: string, name: string) => (
    <button
      key={key}
      type="button"
      onClick={() => pick(name)}
      className={cn(
        "flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 px-3.5 text-left text-base text-ink hover:bg-field",
        value === name && "bg-brand-soft font-semibold"
      )}
    >
      <span className="min-w-0 break-words">{label}</span>
      {value === name && <Check className="size-5 shrink-0" />}
    </button>
  );

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={open}
        aria-label={t("receivedBy")}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-card-border bg-white px-3.5 text-left text-[17px]",
          value ? "font-medium text-ink" : "text-muted-ink"
        )}
      >
        <span className="truncate">{value || t("receivedByPlaceholder")}</span>
        <ChevronDown className={cn("size-5 shrink-0 text-ink transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="overflow-hidden rounded-xl border border-card-border bg-white">
          <div className="max-h-60 divide-y divide-hairline overflow-y-auto">
            {names.map((name) => row(name, name, name))}
            {value && row("", t("noReceiver"), "")}
          </div>
          <div className="flex gap-2 border-t border-hairline p-2">
            <Input
              value={draft}
              aria-label={t("newReceiver")}
              placeholder={t("newReceiver")}
              autoComplete="off"
              className="h-11"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // 中文輸入法選字時的 Enter 不算
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (draft.trim()) pick(draft.trim());
              }}
            />
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => pick(draft.trim())}
              className="h-11 shrink-0 cursor-pointer rounded-xl bg-ink px-4 text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t("addReceiver")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
